package se.soarfulness.app.gen8;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * The hands, body, steps and movements that the Roaming app (drsounds/roaming-android-app) follows, for the THEREMIN app (src/apps/theremin/RoamingFeed.ts). Roaming broadcasts them as
 * se.spacify.app.roaming.event.BODY and MOTION; this binds to its motion service instead, which
 * sends the same values without the wait in Android's broadcast queue. See "Low-latency
 * connection" and "Body and finger tracking" in Roaming's docs.
 *
 * <p>Sends "link" events with how the connection is, a "frame" event for every camera
 * picture and a "motion" event for every step and movement.
 * Bound only while the web app asked for it (start()/stop()) and the app is visible. Binding never
 * starts Roaming's tracking: the user does that, in Roaming.
 */
@CapacitorPlugin(name = "RoamingBody")
public class RoamingBodyPlugin extends Plugin {

    private static final String TAG = "RoamingBody";
    private static final String ROAMING = "se.spacify.app.roaming";
    private static final String ACTION_BIND = "se.spacify.app.roaming.action.BIND_MOTION";

    private static final int MSG_REGISTER = 1;
    private static final int MSG_UNREGISTER = 2;
    private static final int MSG_MOTION = 100;
    private static final int MSG_TRACKING = 101;
    private static final int MSG_BODY = 102;
    /** In arg1 of MSG_REGISTER: send MSG_BODY too. */
    private static final int FLAG_BODY = 1;
    /** The first version of Roaming's protocol with MSG_BODY. */
    private static final int BODY_VERSION = 2;

    private boolean wanted = false;
    private boolean visible = true;
    /** The binding while there is one. Late callbacks of an older one are told apart by it. */
    private Link link = null;

    @PluginMethod
    public void start(PluginCall call) {
        onMain(() -> {
            wanted = true;
            sync();
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        onMain(() -> {
            wanted = false;
            sync();
            call.resolve();
        });
    }

    /** Brings Roaming to the front, so that the user can start it. */
    @PluginMethod
    public void openRoaming(PluginCall call) {
        onMain(() -> {
            Activity activity = getActivity();
            Intent intent = activity.getPackageManager().getLaunchIntentForPackage(ROAMING);
            if (intent != null) activity.startActivity(intent);
            JSObject result = new JSObject();
            result.put("opened", intent != null);
            call.resolve(result);
        });
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        visible = true;
        sync();
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        visible = false;
        sync();
    }

    @Override
    protected void handleOnDestroy() {
        wanted = false;
        sync();
        super.handleOnDestroy();
    }

    /** Capacitor calls plugin methods on a thread of its own; everything here stays on the main one. */
    private void onMain(Runnable work) {
        getActivity().runOnUiThread(work);
    }

    private void sync() {
        boolean shouldListen = wanted && visible;
        if (shouldListen && link == null) {
            link = new Link(getContext());
            link.open();
        } else if (!shouldListen && link != null) {
            link.close();
            link = null;
            tell("connecting");
        }
    }

    private void tell(String state) {
        JSObject data = new JSObject();
        data.put("state", state);
        notifyListeners("link", data);
    }

    private final class Link implements ServiceConnection {

        private final Context context;
        private Messenger service = null;
        private final Messenger incoming = new Messenger(
            new Handler(Looper.getMainLooper()) {
                @Override
                public void handleMessage(Message msg) {
                    if (link != Link.this) return;
                    if (msg.what == MSG_TRACKING) {
                        if (msg.arg2 < BODY_VERSION) tell("outdated");
                        else tell(msg.arg1 == 1 ? "tracking" : "stopped");
                    } else if (msg.what == MSG_MOTION) {
                        notifyListeners("motion", motion(msg.getData()));
                    } else if (msg.what == MSG_BODY) {
                        try {
                            notifyListeners("frame", frame(msg.getData()));
                        } catch (JSONException e) {
                            Log.w(TAG, "Unreadable frame", e);
                        }
                    }
                }
            }
        );

        Link(Context context) {
            this.context = context;
        }

        void open() {
            tell("connecting");
            boolean found = false;
            try {
                Intent intent = new Intent(ACTION_BIND).setPackage(ROAMING);
                found = context.bindService(intent, this, Context.BIND_AUTO_CREATE);
            } catch (SecurityException e) {
                Log.w(TAG, "Could not bind to Roaming", e);
            }
            if (!found) tell("missing");
        }

        void close() {
            send(MSG_UNREGISTER, 0);
            service = null;
            try {
                // Also after a bindService() that returned false, as Android asks for.
                context.unbindService(this);
            } catch (IllegalArgumentException ignored) {
                // Never bound.
            }
        }

        @Override
        public void onServiceConnected(ComponentName name, IBinder binder) {
            if (link != this) return;
            service = new Messenger(binder);
            send(MSG_REGISTER, FLAG_BODY);
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            // Roaming's process ended. Android connects again by itself.
            service = null;
            if (link == this) tell("stopped");
        }

        @Override
        public void onBindingDied(ComponentName name) {
            // Roaming was updated, and this binding won't come back.
            if (link != this) return;
            close();
            link = new Link(context);
            link.open();
        }

        private void send(int what, int flags) {
            if (service == null) return;
            Message message = Message.obtain(null, what, flags, 0);
            message.replyTo = incoming;
            try {
                service.send(message);
            } catch (RemoteException e) {
                // Roaming went away; onServiceDisconnected follows.
            }
        }
    }

    private static JSObject motion(Bundle extras) {
        JSObject out = new JSObject();
        out.put("type", extras.getString("motion_type"));
        out.put("direction", extras.getString("direction"));
        out.put("intensity", number(extras.getFloat("intensity")));
        out.put("source", extras.getString("source"));
        return out;
    }

    /** Roaming's extras as the web side reads them (RoamingFeed.ts). */
    private static JSObject frame(Bundle extras) throws JSONException {
        JSObject out = new JSObject();
        out.put("left", numbers(extras.getFloatArray("left_hand_landmarks")));
        out.put("right", numbers(extras.getFloatArray("right_hand_landmarks")));
        if (extras.getBoolean("body_present")) {
            JSObject body = new JSObject();
            body.put("height", number(extras.getFloat("body_height")));
            body.put("speed", number(extras.getFloat("body_speed")));
            body.put("away", number(extras.getFloat("body_away")));
            body.put("posture", extras.getString("body_posture"));
            body.put("walking", extras.getBoolean("body_walking"));
            body.put("steps", extras.getInt("body_steps"));
            body.put("points", numbers(extras.getFloatArray("body_landmarks")));
            out.put("body", body);
        }
        return out;
    }

    private static JSONArray numbers(float[] values) throws JSONException {
        if (values == null) return null;
        JSONArray out = new JSONArray();
        for (float v : values) out.put(number(v));
        return out;
    }

    /** Four decimals: a tenth of a millimetre, and short, since this is sent for every picture. */
    private static double number(float v) {
        return Float.isNaN(v) || Float.isInfinite(v) ? 0 : Math.round(v * 10_000) / 10_000.0;
    }
}
