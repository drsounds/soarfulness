package se.soarfulness.app.gen8;

import android.content.Context;
import android.util.Log;
import com.getcapacitor.CapConfig;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Tells the web app which product flavor (edition) it runs in, and points the flavor's live updates
 * at its own site.
 *
 * <p>Every flavor (android/app/build.gradle {@code productFlavors}) ships the same web bundle and
 * pulls the same live updates, so the edition can't be baked into the JavaScript. Instead the
 * WebView's user agent gets {@code AppEdition/<flavor>} appended (R.string.app_edition, set per
 * flavor), and src/core/apps/edition.ts reads it synchronously to pick the edition's set of apps
 * (src/core/apps/skus.ts).
 *
 * <p>Capacitor reads {@code android.appendUserAgent} from capacitor.config.json once, when the
 * Bridge is created, and CapConfig has no setter for it. So this copies the bundled config with the
 * tag added into the app's files dir and loads that; MainActivity passes it to the Bridge before
 * super.onCreate(). Any failure returns null, and the Bridge loads the bundled config as usual
 * (the web app then falls back to its default edition).
 *
 * <p>It also sets {@code plugins.LiveUpdate.url} to R.string.live_update_url, so each flavor pulls
 * new web bundles from its own site (Soarfulness: soarfulness.app.spacify.se, Aquafulness:
 * aquafulness.app.spacify.se) and a deploy to one site only updates that flavor.
 */
final class EditionConfig {

    private static final String TAG = "EditionConfig";
    private static final String DIR = "edition-config";

    private EditionConfig() {}

    static CapConfig load(Context context) {
        try {
            String edition = context.getString(R.string.app_edition);
            JSONObject json;
            try (InputStream in = context.getAssets().open("capacitor.config.json")) {
                json = new JSONObject(readAll(in));
            }
            JSONObject android = json.optJSONObject("android");
            if (android == null) {
                android = new JSONObject();
                json.put("android", android);
            }
            String existing = android.optString("appendUserAgent", json.optString("appendUserAgent", ""));
            String tag = "AppEdition/" + edition;
            android.put("appendUserAgent", existing.isEmpty() ? tag : existing + " " + tag);

            String updateUrl = context.getString(R.string.live_update_url);
            if (!updateUrl.isEmpty()) {
                JSONObject plugins = json.optJSONObject("plugins");
                if (plugins == null) {
                    plugins = new JSONObject();
                    json.put("plugins", plugins);
                }
                JSONObject liveUpdate = plugins.optJSONObject("LiveUpdate");
                if (liveUpdate == null) {
                    liveUpdate = new JSONObject();
                    plugins.put("LiveUpdate", liveUpdate);
                }
                liveUpdate.put("url", updateUrl);
            }

            File dir = new File(context.getFilesDir(), DIR);
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            try (FileOutputStream out = new FileOutputStream(new File(dir, "capacitor.config.json"))) {
                out.write(json.toString().getBytes(StandardCharsets.UTF_8));
            }
            return CapConfig.loadFromFile(context, dir.getAbsolutePath());
        } catch (Exception e) {
            Log.w(TAG, "Could not tag the user agent with the app edition", e);
            return null;
        }
    }

    private static String readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
        return buf.toString(StandardCharsets.UTF_8.name());
    }
}
