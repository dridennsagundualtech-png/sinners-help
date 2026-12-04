package app.sinnerscure.bible;

import android.util.Log;

/** The native llama.cpp engine (src/main/cpp). All calls but stop() must come from one thread. */
final class LlmNative {
    interface TextListener {
        void onText(byte[] utf8);
    }

    private static Boolean available;

    private LlmNative() {}

    /** Whether the engine is built into this APK for this phone (arm64 only). */
    static synchronized boolean available(String nativeLibDir) {
        if (available == null) {
            try {
                System.loadLibrary("sinnerscure_llm");
                init(nativeLibDir);
                available = true;
            } catch (Throwable e) {
                Log.w("LocalAi", "Native AI not available", e);
                available = false;
            }
        }
        return available;
    }

    static native void init(String nativeLibDir);
    /** 0 if it could not load; then loadError() says why. */
    static native long load(String path, int nCtx, int nThreads);
    static native String loadError();
    static native int contextSize(long h);
    static native int countTokens(long h, byte[] text);
    static native void begin(long h, float temp, float topP, int topK, float penaltyRepeat);
    /** Null when read, else why not ("Stopped" when stopped). */
    static native String read(long h, byte[] text);
    static native byte[] write(long h, int max, TextListener listener);
    static native void stop(long h);
    static native boolean stopped(long h);
    static native void free(long h);
}
