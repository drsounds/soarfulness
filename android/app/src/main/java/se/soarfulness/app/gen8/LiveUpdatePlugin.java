package se.soarfulness.app.gen8;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Keeps the bundled web app up to date with the deployed site (capacitor.config.ts →
 * plugins.LiveUpdate.url) — see CAPACITOR_APP.md's "Live updates" section.
 *
 * <p>On launch, and on resume at most every {@link #CHECK_INTERVAL_MS}, it checks the site in the
 * background and downloads a newer bundle ({@link LiveUpdater}). When the download is switched to
 * depends on the "autoApply" preference (set from the settings page, src/apps/live-update):
 * <ul>
 *   <li>{@code launch}: on the next launch only (MainActivity → {@link LiveUpdateStore#prepareForLaunch}).
 *   <li>{@code background} (default): also when the app comes back after at least
 *       {@link #APPLY_AFTER_BACKGROUND_MS} out of sight, or right after opening it when the
 *       download finishes within {@link #FRESH_START_WINDOW_MS} — never in the middle of a session.
 *   <li>{@code now}: as soon as it's downloaded (the app reloads).
 * </ul>
 * Offline, or on any failure, the app simply keeps serving what it has — the APK's own bundle at
 * worst.
 *
 * <p>JS side: src/lib/liveUpdate.ts. {@code notifyReady()} must be called once the web app has
 * booted, or the bundle is rolled back after {@link #READY_TIMEOUT_MS} of foreground time.
 */
@CapacitorPlugin(name = "LiveUpdate")
public class LiveUpdatePlugin extends Plugin {

    private static final String TAG = "LiveUpdate";
    private static final long CHECK_INTERVAL_MS = 15 * 60 * 1000L;
    private static final long READY_TIMEOUT_MS = 30_000L;
    private static final long APPLY_AFTER_BACKGROUND_MS = 60_000L;
    private static final long FRESH_START_WINDOW_MS = 10_000L;
    private static final long PROGRESS_EVENT_INTERVAL_MS = 150L;

    static final String APPLY_LAUNCH = "launch";
    static final String APPLY_BACKGROUND = "background";
    static final String APPLY_NOW = "now";

    private static final String PREFS = "AquafulnessLiveUpdateSettings";
    private static final String KEY_AUTO_CHECK = "autoCheck";
    private static final String KEY_AUTO_APPLY = "autoApply";
    private static final String KEY_LAST_CHECK_AT = "lastCheckAt";
    private static final String KEY_LAST_STATUS = "lastStatus";
    private static final String KEY_LAST_VERSION = "lastVersion";
    private static final String KEY_LAST_ERROR = "lastError";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable readyTimeout = this::onReadyTimeout;
    private String url;
    private boolean configAutoCheck;
    private long lastCheckAt = 0;
    /**
     * Foreground time the served trial bundle still has to call notifyReady(), or -1 when it isn't
     * on trial (or already confirmed). The clock only runs while the activity is resumed: a bundle
     * that was still booting when the app was sent to the background (or the screen turned off)
     * used to be rolled back — reloading the app onto the previous, older web app mid-session —
     * and then blocked as "failed" for good, even though nothing was wrong with it.
     */
    private long readyRemainingMs = -1;
    private long readyTimerStartedAt = 0;
    private boolean resumed = false;
    /** Main thread only: whether the activity is visible (started), and since when / since when not. */
    private boolean started = false;
    private long startedAt = 0;
    private long stoppedAt = 0;
    /** Checks queued or running on the executor (main thread reads it for the state). */
    private final AtomicInteger checksInFlight = new AtomicInteger();
    private volatile JSObject lastProgress = null;
    private long lastProgressEventAt = 0;

    @Override
    public void load() {
        url = getConfig().getString("url", null);
        configAutoCheck = getConfig().getBoolean("autoCheck", true);
        // load() runs while the activity is being created, i.e. on its way to the foreground.
        started = true;
        startedAt = SystemClock.uptimeMillis();
        if (LiveUpdateStore.isTrial(getContext())) {
            readyRemainingMs = READY_TIMEOUT_MS;
            resumed = true;
            startReadyTimer();
        }
        if (autoCheck()) checkInBackground(null, false);
    }

    @Override
    protected void handleOnStart() {
        boolean wasStopped = !started && stoppedAt > 0;
        long awayMs = wasStopped ? SystemClock.uptimeMillis() - stoppedAt : 0;
        started = true;
        startedAt = SystemClock.uptimeMillis();
        if (LiveUpdateStore.pending(getContext()).isEmpty()) return;
        String mode = autoApply();
        if (APPLY_NOW.equals(mode) || (APPLY_BACKGROUND.equals(mode) && wasStopped && awayMs >= APPLY_AFTER_BACKGROUND_MS)) {
            applyPendingNow("back after " + awayMs / 1000 + " s");
        }
    }

    @Override
    protected void handleOnStop() {
        started = false;
        stoppedAt = SystemClock.uptimeMillis();
    }

    @Override
    protected void handleOnResume() {
        resumed = true;
        startReadyTimer();
        if (autoCheck() && System.currentTimeMillis() - lastCheckAt > CHECK_INTERVAL_MS) {
            checkInBackground(null, false);
        }
    }

    @Override
    protected void handleOnPause() {
        resumed = false;
        if (readyRemainingMs > 0 && readyTimerStartedAt > 0) {
            mainHandler.removeCallbacks(readyTimeout);
            readyRemainingMs = Math.max(1, readyRemainingMs - (SystemClock.uptimeMillis() - readyTimerStartedAt));
            readyTimerStartedAt = 0;
        }
    }

    private void startReadyTimer() {
        if (!resumed || readyRemainingMs <= 0 || readyTimerStartedAt > 0) return;
        readyTimerStartedAt = SystemClock.uptimeMillis();
        mainHandler.postDelayed(readyTimeout, readyRemainingMs);
    }

    private void stopReadyTimer() {
        mainHandler.removeCallbacks(readyTimeout);
        readyRemainingMs = -1;
        readyTimerStartedAt = 0;
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.removeCallbacks(readyTimeout);
        executor.shutdownNow();
    }

    /** Called by the web app once it has booted — confirms a freshly applied bundle works. */
    @PluginMethod
    public void notifyReady(PluginCall call) {
        // Confirm first: a timeout already queued on the main thread sees the bundle is no longer
        // on trial and does nothing. Plugin methods run off the main thread; the timer state lives
        // on it.
        LiveUpdateStore.confirm(getContext());
        mainHandler.post(this::stopReadyTimer);
        call.resolve();
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(state());
    }

    /** {autoCheck?: boolean, autoApply?: "launch" | "background" | "now"} — kept across launches. */
    @PluginMethod
    public void setPreferences(PluginCall call) {
        SharedPreferences.Editor edit = prefs().edit();
        Boolean check = call.getBoolean("autoCheck");
        if (check != null) edit.putBoolean(KEY_AUTO_CHECK, check);
        String apply = call.getString("autoApply");
        if (apply != null) {
            if (!APPLY_LAUNCH.equals(apply) && !APPLY_BACKGROUND.equals(apply) && !APPLY_NOW.equals(apply)) {
                call.reject("autoApply must be launch, background or now");
                return;
            }
            edit.putString(KEY_AUTO_APPLY, apply);
        }
        edit.commit();
        JSObject state = state();
        notifyListeners("state", state);
        call.resolve(state);
    }

    /**
     * Checks the site now; resolves with {status, version} once any download has finished.
     * {retryFailed: true} (the settings page's button) gives a version that was rolled back once
     * another try.
     */
    @PluginMethod
    public void check(PluginCall call) {
        checkInBackground(call, Boolean.TRUE.equals(call.getBoolean("retryFailed", false)));
    }

    /** Switches to a downloaded bundle right away (reloading the web view) instead of on the next launch. */
    @PluginMethod
    public void apply(PluginCall call) {
        JSObject result = new JSObject();
        result.put("applied", !LiveUpdateStore.pending(getContext()).isEmpty());
        call.resolve(result);
        mainHandler.post(() -> applyPendingNow("requested by the app"));
    }

    /** Goes back to the web app bundled in the APK (reloading the web view). */
    @PluginMethod
    public void reset(PluginCall call) {
        mainHandler.post(this::stopReadyTimer);
        LiveUpdateStore.resetToBundled(getContext());
        call.resolve();
        getBridge().setServerAssetPath(LiveUpdateStore.BUNDLED_ASSET_DIR);
    }

    /** Main thread. */
    private void applyPendingNow(String why) {
        File dir = LiveUpdateStore.applyPending(getContext());
        if (dir == null) return;
        Log.i(TAG, "Switching to web bundle " + LiveUpdateStore.current(getContext()) + " (" + why + ")");
        stopReadyTimer();
        readyRemainingMs = READY_TIMEOUT_MS;
        startReadyTimer();
        getBridge().setServerBasePath(dir.getAbsolutePath());
    }

    /** Main thread: a background download just finished. */
    private void onUpdateDownloaded(boolean byHand) {
        if (byHand || !started) return; // the settings page applies it; or handleOnStart() will
        String mode = autoApply();
        boolean freshStart = SystemClock.uptimeMillis() - startedAt <= FRESH_START_WINDOW_MS;
        if (APPLY_NOW.equals(mode) || (APPLY_BACKGROUND.equals(mode) && freshStart)) {
            applyPendingNow(APPLY_NOW.equals(mode) ? "downloaded" : "downloaded right after opening the app");
        }
    }

    private void checkInBackground(PluginCall call, boolean retryFailed) {
        if (url == null || url.isEmpty()) {
            if (call != null) call.reject("plugins.LiveUpdate.url is not configured");
            return;
        }
        lastCheckAt = System.currentTimeMillis();
        checksInFlight.incrementAndGet();
        notifyListeners("state", state());
        executor.execute(() -> {
            String status = null;
            String version = null;
            String error = null;
            try {
                LiveUpdater.Result result = new LiveUpdater(getContext(), url)
                    .retryFailed(retryFailed)
                    .onProgress(this::onProgress)
                    .run();
                status = result.status;
                version = result.version;
                if (LiveUpdater.STATUS_READY.equals(result.status)) {
                    JSObject event = new JSObject();
                    event.put("version", result.version);
                    notifyListeners("updateReady", event);
                    mainHandler.post(() -> onUpdateDownloaded(call != null));
                }
                if (call != null) {
                    JSObject ret = new JSObject();
                    ret.put("status", result.status);
                    ret.put("version", result.version);
                    call.resolve(ret);
                }
            } catch (Exception e) {
                // Offline, a deploy caught halfway, out of space… — keep what we have, try again later.
                error = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                Log.w(TAG, "Live update check failed: " + error);
                if (call != null) call.reject(error, e);
            } finally {
                prefs()
                    .edit()
                    .putLong(KEY_LAST_CHECK_AT, System.currentTimeMillis())
                    .putString(KEY_LAST_STATUS, error != null ? "error" : status)
                    .putString(KEY_LAST_VERSION, version)
                    .putString(KEY_LAST_ERROR, error)
                    .commit();
                lastProgress = null;
                checksInFlight.decrementAndGet();
                notifyListeners("state", state());
            }
        });
    }

    /** Worker threads. */
    private void onProgress(String phase, int doneFiles, int totalFiles, long doneBytes, long totalBytes) {
        JSObject p = new JSObject();
        p.put("phase", phase);
        p.put("doneFiles", doneFiles);
        p.put("totalFiles", totalFiles);
        p.put("doneBytes", doneBytes);
        p.put("totalBytes", totalBytes);
        lastProgress = p;
        long now = SystemClock.uptimeMillis();
        boolean last = doneFiles == totalFiles || !"downloading".equals(phase);
        synchronized (this) {
            if (!last && now - lastProgressEventAt < PROGRESS_EVENT_INTERVAL_MS) return;
            lastProgressEventAt = now;
        }
        notifyListeners("progress", p);
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private boolean autoCheck() {
        return prefs().getBoolean(KEY_AUTO_CHECK, configAutoCheck);
    }

    private String autoApply() {
        return prefs().getString(KEY_AUTO_APPLY, APPLY_BACKGROUND);
    }

    private JSObject state() {
        Context context = getContext();
        SharedPreferences p = prefs();
        String current = LiveUpdateStore.current(context);
        String pending = LiveUpdateStore.pending(context);
        JSObject state = new JSObject();
        state.put("url", url);
        state.put("current", current);
        state.put("pending", pending);
        state.put("bundled", LiveUpdater.bundledVersion(context));
        state.put("trial", LiveUpdateStore.isTrial(context));
        state.put("currentBuiltAt", LiveUpdateStore.bundleGeneratedAt(context, current));
        state.put("pendingBuiltAt", pending.isEmpty() ? "" : LiveUpdateStore.bundleGeneratedAt(context, pending));
        state.put("bundledBuiltAt", LiveUpdateStore.bundledGeneratedAt(context));
        state.put("autoCheck", autoCheck());
        state.put("autoApply", autoApply());
        state.put("checking", checksInFlight.get() > 0);
        state.put("progress", lastProgress);
        state.put("lastCheckAt", p.getLong(KEY_LAST_CHECK_AT, 0));
        state.put("lastStatus", p.getString(KEY_LAST_STATUS, ""));
        state.put("lastVersion", p.getString(KEY_LAST_VERSION, ""));
        state.put("lastError", p.getString(KEY_LAST_ERROR, ""));
        return state;
    }

    private void onReadyTimeout() {
        readyRemainingMs = -1;
        readyTimerStartedAt = 0;
        if (!LiveUpdateStore.isTrial(getContext())) return;
        Log.w(TAG, "Web bundle " + LiveUpdateStore.current(getContext()) + " never called notifyReady(); rolling back");
        File dir = LiveUpdateStore.rollback(getContext());
        if (dir != null) {
            getBridge().setServerBasePath(dir.getAbsolutePath());
        } else {
            getBridge().setServerAssetPath(LiveUpdateStore.BUNDLED_ASSET_DIR);
        }
    }
}
