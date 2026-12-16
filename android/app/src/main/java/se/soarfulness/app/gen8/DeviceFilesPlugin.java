package se.soarfulness.app.gen8;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import org.json.JSONException;

/**
 * Saving files to / opening files from the device through Android's own document pickers
 * (Storage Access Framework, so no storage permission is needed). The WebView can't do either
 * itself: it has no download handler for the web app's blob downloads, and its file chooser
 * filters on MIME types that .json files usually aren't labelled with. JS side:
 * src/lib/deviceFiles.ts.
 *
 * Big saves (EXPORTERA ALLA SPARADE can be many MB) go through a temp file: the web code streams
 * the bytes into it in small chunks (appendToTempFile), then saveTempFile opens the picker with
 * only the temp file's id and copies it to the picked document natively. The picker call must
 * stay small, because Capacitor writes a pending activity call's options into the activity's
 * saved instance state when the picker covers it, and a Bundle over ~1 MB crashes the app with
 * TransactionTooLargeException (see saveInstanceState below).
 */
@CapacitorPlugin(name = "DeviceFiles")
public class DeviceFilesPlugin extends Plugin {

    private static final String TEMP_DIR = "device-files-export";
    private static final Pattern TEMP_ID = Pattern.compile("^[0-9a-f-]{36}$");
    /** Temp files older than this are left over from a killed process or an abandoned export. */
    private static final long STALE_TEMP_MS = 24L * 60 * 60 * 1000;

    /** One thread, so chunks of a temp file are always written in the order they were sent. */
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        io.execute(this::deleteStaleTempFiles);
    }

    /**
     * Never persist a pending call's options. Capacitor's Bridge.saveInstanceState puts them
     * (twice: once from here, once itself, but only when this returns non-null) into the
     * activity's saved state when the save/open picker covers the app. saveFile's options hold
     * the whole file, and a Bundle over ~1 MB makes Android throw TransactionTooLargeException
     * in onStop, which crashed the app when exporting all saved states. This plugin can't resume
     * a call after process death anyway (the JS promise is gone with the WebView).
     */
    @Override
    protected Bundle saveInstanceState() {
        return null;
    }

    /** { filename, mimeType, data, encoding: "utf8" | "base64" } → { saved } */
    @PluginMethod
    public void saveFile(PluginCall call) {
        if (call.getString("data") == null) {
            call.reject("data is required");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("filename", "aquafulness"));
        startActivityForResult(call, intent, "saveFileResult");
    }

    @ActivityCallback
    private void saveFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = pickedUri(result);
        if (uri == null) {
            JSObject r = new JSObject();
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        new Thread(() -> {
            try {
                String data = call.getString("data", "");
                byte[] bytes = "base64".equals(call.getString("encoding"))
                    ? Base64.decode(data, Base64.DEFAULT)
                    : data.getBytes(StandardCharsets.UTF_8);
                // "wt": truncate, in case the user picked an existing, longer file to overwrite.
                try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IllegalStateException("No output stream for " + uri);
                    out.write(bytes);
                }
                JSObject r = new JSObject();
                r.put("saved", true);
                call.resolve(r);
            } catch (OutOfMemoryError e) {
                call.reject("File is too large", "TOO_LARGE");
            } catch (Exception e) {
                call.reject("Couldn't write the file", e);
            }
        }).start();
    }

    /**
     * { id?, data (base64), } → { id }. Appends a chunk to a temp file in the app's cache, creating
     * it (and a new id) when no id is given. Chunks are base64 so a chunk boundary can fall
     * anywhere in the file's bytes, even inside a multi-byte UTF-8 character.
     */
    @PluginMethod
    public void appendToTempFile(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("data is required");
            return;
        }
        String given = call.getString("id");
        if (given != null && !TEMP_ID.matcher(given).matches()) {
            call.reject("Unknown temp file", "NOT_FOUND");
            return;
        }
        String id = given != null ? given : UUID.randomUUID().toString();
        io.execute(() -> {
            try {
                File file = tempFile(id);
                if (given != null && !file.isFile()) {
                    call.reject("Unknown temp file", "NOT_FOUND");
                    return;
                }
                File dir = file.getParentFile();
                if (dir != null && !dir.isDirectory() && !dir.mkdirs()) {
                    throw new IllegalStateException("Couldn't create " + dir);
                }
                byte[] bytes = Base64.decode(data, Base64.DEFAULT);
                try (OutputStream out = new FileOutputStream(file, given != null)) {
                    out.write(bytes);
                }
                JSObject r = new JSObject();
                r.put("id", id);
                call.resolve(r);
            } catch (OutOfMemoryError e) {
                tempFile(id).delete();
                call.reject("File is too large", "TOO_LARGE");
            } catch (Exception e) {
                tempFile(id).delete();
                call.reject("Couldn't write the file", e);
            }
        });
    }

    /**
     * { id, filename, mimeType } → { saved }. Opens the "save as" picker and copies the temp file
     * written by appendToTempFile to the picked document. The temp file is deleted either way.
     */
    @PluginMethod
    public void saveTempFile(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !TEMP_ID.matcher(id).matches() || !tempFile(id).isFile()) {
            call.reject("Unknown temp file", "NOT_FOUND");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(call.getString("mimeType", "application/octet-stream"));
        intent.putExtra(Intent.EXTRA_TITLE, call.getString("filename", "aquafulness"));
        startActivityForResult(call, intent, "saveTempFileResult");
    }

    @ActivityCallback
    private void saveTempFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        File file = tempFile(call.getString("id", ""));
        Uri uri = pickedUri(result);
        if (uri == null) {
            io.execute(file::delete);
            JSObject r = new JSObject();
            r.put("saved", false);
            call.resolve(r);
            return;
        }
        io.execute(() -> {
            try (
                InputStream in = new FileInputStream(file);
                // "wt": truncate, in case the user picked an existing, longer file to overwrite.
                OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")
            ) {
                if (out == null) throw new IllegalStateException("No output stream for " + uri);
                byte[] chunk = new byte[64 * 1024];
                int n;
                while ((n = in.read(chunk)) != -1) out.write(chunk, 0, n);
                JSObject r = new JSObject();
                r.put("saved", true);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Couldn't write the file", e);
            } finally {
                file.delete();
            }
        });
    }

    /** { id } → {}. Deletes a temp file the web code gave up on. */
    @PluginMethod
    public void discardTempFile(PluginCall call) {
        String id = call.getString("id");
        if (id != null && TEMP_ID.matcher(id).matches()) io.execute(() -> tempFile(id).delete());
        call.resolve();
    }

    private File tempFile(String id) {
        return new File(new File(getContext().getCacheDir(), TEMP_DIR), id);
    }

    private void deleteStaleTempFiles() {
        File[] files = new File(getContext().getCacheDir(), TEMP_DIR).listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - STALE_TEMP_MS;
        for (File f : files) if (f.lastModified() < cutoff) f.delete();
    }

    /**
     * { mimeTypes?: string[], encoding: "utf8" | "base64", maxBytes?: number } → { name, mimeType, data }
     * or {} if cancelled. With maxBytes, a bigger file is rejected with code "TOO_LARGE" before (or,
     * when the provider doesn't report a size, while) reading it, so a huge pick can't run the app
     * out of memory.
     */
    @PluginMethod
    public void openFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        JSArray mimeTypes = call.getArray("mimeTypes");
        if (mimeTypes != null && mimeTypes.length() > 0) {
            try {
                intent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes.<String>toList().toArray(new String[0]));
            } catch (JSONException e) {
                call.reject("mimeTypes must be strings", e);
                return;
            }
        }
        startActivityForResult(call, intent, "openFileResult");
    }

    @ActivityCallback
    private void openFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = pickedUri(result);
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }
        long maxBytes = call.getLong("maxBytes", 0L);
        if (maxBytes > 0) {
            long size = sizeOf(uri);
            if (size > maxBytes) {
                call.reject("File is too large", "TOO_LARGE");
                return;
            }
        }
        new Thread(() -> {
            try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IllegalStateException("No input stream for " + uri);
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[64 * 1024];
                int n;
                long total = 0;
                while ((n = in.read(chunk)) != -1) {
                    total += n;
                    if (maxBytes > 0 && total > maxBytes) {
                        call.reject("File is too large", "TOO_LARGE");
                        return;
                    }
                    buffer.write(chunk, 0, n);
                }
                byte[] bytes = buffer.toByteArray();
                JSObject r = new JSObject();
                r.put("name", displayName(uri));
                r.put("mimeType", getContext().getContentResolver().getType(uri));
                r.put(
                    "data",
                    "base64".equals(call.getString("encoding"))
                        ? Base64.encodeToString(bytes, Base64.NO_WRAP)
                        : new String(bytes, StandardCharsets.UTF_8)
                );
                call.resolve(r);
            } catch (OutOfMemoryError e) {
                call.reject("File is too large", "TOO_LARGE");
            } catch (Exception e) {
                call.reject("Couldn't read the file", e);
            }
        }).start();
    }

    private static Uri pickedUri(ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK) return null;
        Intent data = result.getData();
        return data != null ? data.getData() : null;
    }

    /** The provider-reported size in bytes, or -1 when unknown. */
    private long sizeOf(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.SIZE }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) {
            // Unknown size: the read loop enforces maxBytes instead.
        }
        return -1;
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {
            // Some providers don't support the query; the name is only cosmetic.
        }
        return uri.getLastPathSegment();
    }
}
