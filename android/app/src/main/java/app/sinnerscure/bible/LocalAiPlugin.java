package app.sinnerscure.bible;

import android.app.ActivityManager;
import android.content.Context;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The optional larger AI for Ask Scripture, turned on in Settings (src/lib/counsel/native-ai.ts).
 * The model file is downloaded once into the app's private files (models/), resuming if the
 * download is cut, and checked against its SHA-256. The engine (LlmNative) runs on one thread:
 * begin(), read({ text }) and write({ max }) work like the WebView engine in llm.ts, and write
 * sends "text" events { text } as the sentence grows. Nothing is sent anywhere but the download.
 *
 * info() → { native, ramMB, cores, file sizes } so the app offers it only on phones that can run it.
 */
@CapacitorPlugin(name = "LocalAi")
public class LocalAiPlugin extends Plugin {
    private final ExecutorService engineThread = Executors.newSingleThreadExecutor();
    private final ExecutorService downloadThread = Executors.newSingleThreadExecutor();
    private volatile boolean cancelDownload = false;
    private volatile long handle = 0;
    private String loadedFile = null;

    private File modelDir() {
        File d = new File(getContext().getFilesDir(), "models");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    private File modelFile(PluginCall call) {
        String name = call.getString("file", "");
        if (name == null || !name.matches("[A-Za-z0-9._-]+\\.gguf")) return null;
        return new File(modelDir(), name);
    }

    private boolean nativeReady() {
        return LlmNative.available(getContext().getApplicationInfo().nativeLibraryDir);
    }

    @PluginMethod
    public void info(PluginCall call) {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mem = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mem);
        JSObject out = new JSObject();
        out.put("native", nativeReady());
        out.put("ramMB", mem.totalMem / (1024 * 1024));
        out.put("cores", Runtime.getRuntime().availableProcessors());
        File f = modelFile(call);
        out.put("bytes", f != null && f.exists() ? f.length() : 0);
        File part = f == null ? null : new File(f.getPath() + ".part");
        out.put("partBytes", part != null && part.exists() ? part.length() : 0);
        out.put("loaded", handle != 0 && f != null && f.getName().equals(loadedFile));
        out.put("freeMB", modelDir().getUsableSpace() / (1024 * 1024));
        call.resolve(out);
    }

    /** download({ file, urls: string[], sha256, bytes }): tries each link in turn, resuming. */
    @PluginMethod
    public void download(PluginCall call) {
        File target = modelFile(call);
        JSArray urls = call.getArray("urls");
        String sha = call.getString("sha256", "");
        if (target == null || urls == null || urls.length() == 0 || sha == null || sha.isEmpty()) {
            call.reject("Bad download request");
            return;
        }
        cancelDownload = false;
        call.setKeepAlive(true);
        downloadThread.execute(() -> {
            File part = new File(target.getPath() + ".part");
            String lastError = "No link worked";
            for (int i = 0; i < urls.length() && !cancelDownload; i++) {
                try {
                    fetch(urls.getString(i), part);
                    if (cancelDownload) break;
                    notifyListeners("download", progress("checking", part.length(), part.length()));
                    if (!sha.equalsIgnoreCase(sha256(part))) {
                        //noinspection ResultOfMethodCallIgnored
                        part.delete();
                        lastError = "The downloaded file was damaged; please try again.";
                        continue;
                    }
                    if (!part.renameTo(target)) throw new IOException("Could not save the model");
                    JSObject done = new JSObject();
                    done.put("bytes", target.length());
                    call.resolve(done);
                    call.setKeepAlive(false);
                    return;
                } catch (Exception e) {
                    lastError = e.getMessage() == null ? e.toString() : e.getMessage();
                }
            }
            call.setKeepAlive(false);
            call.reject(cancelDownload ? "Cancelled" : lastError);
        });
    }

    private JSObject progress(String phase, long received, long total) {
        JSObject p = new JSObject();
        p.put("phase", phase);
        p.put("received", received);
        p.put("total", total);
        return p;
    }

    private void fetch(String link, File part) throws IOException {
        long have = part.exists() ? part.length() : 0;
        HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        int code = c.getResponseCode();
        if (code == 416) return; // already complete
        if (code != 200 && code != 206) throw new IOException("Download failed (" + code + ")");
        if (code == 200) have = 0; // the server ignored the range: start again
        long total = have + Math.max(c.getContentLengthLong(), 0);
        try (InputStream in = c.getInputStream();
             RandomAccessFile out = new RandomAccessFile(part, "rw")) {
            out.setLength(have);
            out.seek(have);
            byte[] buf = new byte[1 << 16];
            long last = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                if (cancelDownload) return;
                out.write(buf, 0, n);
                have += n;
                long now = System.currentTimeMillis();
                if (now - last > 400) {
                    last = now;
                    notifyListeners("download", progress("download", have, total));
                }
            }
        } finally {
            c.disconnect();
        }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(f)) {
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelDownload = true;
        call.resolve();
    }

    /** remove({ file }): unloads and deletes the model and any partial download. */
    @PluginMethod
    public void remove(PluginCall call) {
        File f = modelFile(call);
        cancelDownload = true;
        engineThread.execute(() -> {
            freeEngine();
            if (f != null) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
                //noinspection ResultOfMethodCallIgnored
                new File(f.getPath() + ".part").delete();
            }
            call.resolve();
        });
    }

    private void freeEngine() {
        if (handle != 0) {
            LlmNative.free(handle);
            handle = 0;
            loadedFile = null;
        }
    }

    /** load({ file, nCtx }) → { nCtx }. Keeps the model open until unload() or another file. */
    @PluginMethod
    public void load(PluginCall call) {
        File f = modelFile(call);
        int nCtx = call.getInt("nCtx", 2048);
        if (f == null || !f.exists()) {
            call.reject("The AI is not downloaded");
            return;
        }
        if (!nativeReady()) {
            call.reject("This phone cannot run the larger AI");
            return;
        }
        engineThread.execute(() -> {
            if (handle == 0 || !f.getName().equals(loadedFile)) {
                freeEngine();
                int cores = Runtime.getRuntime().availableProcessors();
                int threads = Math.max(2, Math.min(4, cores / 2));
                long h = LlmNative.load(f.getPath(), nCtx, threads);
                if (h == 0) {
                    call.reject(LlmNative.loadError());
                    return;
                }
                handle = h;
                loadedFile = f.getName();
            }
            JSObject out = new JSObject();
            out.put("nCtx", LlmNative.contextSize(handle));
            call.resolve(out);
        });
    }

    @PluginMethod
    public void unload(PluginCall call) {
        engineThread.execute(() -> {
            freeEngine();
            call.resolve();
        });
    }

    private boolean needEngine(PluginCall call) {
        if (handle != 0) return true;
        call.reject("The AI is not open");
        return false;
    }

    private static byte[] utf8(PluginCall call) {
        String t = call.getString("text", "");
        return (t == null ? "" : t).getBytes(StandardCharsets.UTF_8);
    }

    @PluginMethod
    public void countTokens(PluginCall call) {
        engineThread.execute(() -> {
            if (!needEngine(call)) return;
            JSObject out = new JSObject();
            out.put("n", LlmNative.countTokens(handle, utf8(call)));
            call.resolve(out);
        });
    }

    /** begin({ temp, topP, topK, penaltyRepeat }): starts a new reflection. */
    @PluginMethod
    public void begin(PluginCall call) {
        engineThread.execute(() -> {
            if (!needEngine(call)) return;
            LlmNative.begin(
                    handle,
                    call.getFloat("temp", 0.35f),
                    call.getFloat("topP", 0.9f),
                    call.getInt("topK", 40),
                    call.getFloat("penaltyRepeat", 1.15f));
            call.resolve();
        });
    }

    @PluginMethod
    public void read(PluginCall call) {
        engineThread.execute(() -> {
            if (!needEngine(call)) return;
            String error = LlmNative.read(handle, utf8(call));
            if (error == null) call.resolve();
            else call.reject(error, "Stopped".equals(error) ? "STOPPED" : null);
        });
    }

    /** write({ max }) → { text, stopped }, sending "text" events as it grows. */
    @PluginMethod
    public void write(PluginCall call) {
        int max = call.getInt("max", 48);
        engineThread.execute(() -> {
            if (!needEngine(call)) return;
            byte[] out = LlmNative.write(handle, max, bytes -> {
                JSObject ev = new JSObject();
                ev.put("text", new String(bytes, StandardCharsets.UTF_8));
                notifyListeners("text", ev);
            });
            JSObject res = new JSObject();
            res.put("text", new String(out, StandardCharsets.UTF_8));
            res.put("stopped", LlmNative.stopped(handle));
            call.resolve(res);
        });
    }

    /** Stops read() or write() at once; the next begin() clears it. */
    @PluginMethod
    public void stop(PluginCall call) {
        long h = handle;
        if (h != 0) LlmNative.stop(h);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        long h = handle;
        if (h != 0) LlmNative.stop(h);
        engineThread.execute(this::freeEngine);
        engineThread.shutdown();
        downloadThread.shutdownNow();
    }
}
