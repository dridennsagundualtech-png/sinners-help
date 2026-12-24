package app.sinnerscure.bible;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * What the app asks of the phone itself (src/lib/phone.ts):
 *   keepAwake({ on })          the screen stays on while praying or reading
 *   saveFile({ name, text })   Android's "save as" screen, for a backup → { saved }
 *   shareFile({ name, text })  Android's share screen with the backup as a file
 * and the phone's font size (window.PhoneText).
 */
@CapacitorPlugin(name = "Phone")
public class PhonePlugin extends Plugin {
    private static final String JSON = "application/json";

    /** The phone's font size, read by the page before its first paint (src/lib/text-scale.ts). */
    private static class PhoneText {
        private final float scale;

        PhoneText(float scale) {
            this.scale = scale;
        }

        @JavascriptInterface
        public float scale() {
            return scale;
        }
    }

    /** Runs before the page loads. Changing the phone's font size starts the activity again. */
    @Override
    public void load() {
        WebView web = getBridge().getWebView();
        // The page grows its own words and makes room for them, so the WebView must not as well.
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(
                new PhoneText(getContext().getResources().getConfiguration().fontScale), "PhoneText");
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(JSON)
                .putExtra(Intent.EXTRA_TITLE, call.getString("name", "sinners-help.json"));
        try {
            startActivityForResult(call, intent, "onPlaceChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("No app to save files with");
        }
    }

    @ActivityCallback
    private void onPlaceChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // Google Drive and others may take a moment.
        execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")) {
                if (out == null) throw new IOException("The file could not be opened");
                out.write(textOf(call));
                call.resolve(new JSObject().put("saved", true));
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            }
        });
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name", "");
        if (name == null || !name.matches("[A-Za-z0-9._-]+\\.json")) {
            call.reject("Bad file name");
            return;
        }
        try {
            // One copy at a time, in the cache: older ones hold notes and are not needed.
            File dir = new File(getContext().getCacheDir(), "copies");
            File[] old = dir.listFiles();
            //noinspection ResultOfMethodCallIgnored
            if (old != null) for (File f : old) f.delete();
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File file = new File(dir, name);
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(textOf(call));
            }
            Uri uri = FileProvider.getUriForFile(
                    getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                    .setType(JSON)
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(name, uri));
            getActivity().startActivity(Intent.createChooser(send, name));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
        }
    }

    private static byte[] textOf(PluginCall call) {
        String text = call.getString("text", "");
        return (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
    }
}
