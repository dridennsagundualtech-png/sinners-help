package app.sinnerscure.bible;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.function.BooleanSupplier;

/** Downloads of the optional files (AI model, reading voices): resumed when cut, then checked. */
final class Downloads {
    interface Progress {
        void at(long received, long total);
    }

    private Downloads() {}

    /** Adds to `part` what it is missing. Returns early, without an error, when `cancelled`. */
    static void fetch(String link, File part, BooleanSupplier cancelled, Progress progress)
            throws IOException {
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
                if (cancelled.getAsBoolean()) return;
                out.write(buf, 0, n);
                have += n;
                long now = System.currentTimeMillis();
                if (now - last > 400) {
                    last = now;
                    progress.at(have, total);
                }
            }
        } finally {
            c.disconnect();
        }
        if (have < total) throw new IOException("The connection was cut");
    }

    static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
