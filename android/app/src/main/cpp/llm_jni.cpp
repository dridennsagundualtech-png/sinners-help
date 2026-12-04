// JNI bridge for LlmNative.java. Text crosses as UTF-8 byte arrays, because JNI's own strings
// use modified UTF-8 and would break emoji and other four-byte characters.
#include <jni.h>

#include <mutex>
#include <string>

#include "ggml-backend.h"
#include "llama.h"
#include "llm_engine.h"

namespace {
std::mutex error_lock;
std::string load_error;

std::string bytes_of(JNIEnv *env, jbyteArray array) {
    jsize n = env->GetArrayLength(array);
    std::string out((size_t)n, '\0');
    if (n > 0) env->GetByteArrayRegion(array, 0, n, reinterpret_cast<jbyte *>(&out[0]));
    return out;
}

jbyteArray array_of(JNIEnv *env, const std::string &s) {
    jbyteArray out = env->NewByteArray((jsize)s.size());
    if (out && !s.empty())
        env->SetByteArrayRegion(out, 0, (jsize)s.size(), reinterpret_cast<const jbyte *>(s.data()));
    return out;
}

LlmEngine *engine(jlong handle) { return reinterpret_cast<LlmEngine *>(handle); }
}  // namespace

extern "C" {

// Loads the CPU code built for this phone's processor (from the app's native library folder).
JNIEXPORT void JNICALL Java_app_sinnerscure_bible_LlmNative_init(JNIEnv *env, jclass, jstring lib_dir) {
    static std::once_flag once;
    const char *dir = env->GetStringUTFChars(lib_dir, nullptr);
    std::string d = dir;
    env->ReleaseStringUTFChars(lib_dir, dir);
    std::call_once(once, [&] {
        ggml_backend_load_all_from_path(d.c_str());
        llama_backend_init();
    });
}

JNIEXPORT jlong JNICALL Java_app_sinnerscure_bible_LlmNative_load(JNIEnv *env, jclass, jstring path,
                                                                    jint n_ctx, jint n_threads) {
    const char *p = env->GetStringUTFChars(path, nullptr);
    std::string error;
    LlmEngine *e = LlmEngine::load(p, n_ctx, n_threads, error);
    env->ReleaseStringUTFChars(path, p);
    std::lock_guard<std::mutex> lock(error_lock);
    load_error = error;
    return reinterpret_cast<jlong>(e);
}

JNIEXPORT jstring JNICALL Java_app_sinnerscure_bible_LlmNative_loadError(JNIEnv *env, jclass) {
    std::lock_guard<std::mutex> lock(error_lock);
    return env->NewStringUTF(load_error.c_str());
}

JNIEXPORT jint JNICALL Java_app_sinnerscure_bible_LlmNative_contextSize(JNIEnv *, jclass, jlong h) {
    return engine(h)->context_size();
}

JNIEXPORT jint JNICALL Java_app_sinnerscure_bible_LlmNative_countTokens(JNIEnv *env, jclass, jlong h,
                                                                          jbyteArray text) {
    return engine(h)->count_tokens(bytes_of(env, text));
}

JNIEXPORT void JNICALL Java_app_sinnerscure_bible_LlmNative_begin(JNIEnv *, jclass, jlong h, jfloat temp,
                                                                    jfloat top_p, jint top_k,
                                                                    jfloat penalty) {
    LlmEngine::Sampling s;
    s.temp = temp;
    s.top_p = top_p;
    s.top_k = top_k;
    s.penalty_repeat = penalty;
    engine(h)->begin(s);
}

// Null when read, else why not ("Stopped" when stopped).
JNIEXPORT jstring JNICALL Java_app_sinnerscure_bible_LlmNative_read(JNIEnv *env, jclass, jlong h,
                                                                      jbyteArray text) {
    std::string error;
    if (engine(h)->read(bytes_of(env, text), error)) return nullptr;
    return env->NewStringUTF(error.c_str());
}

JNIEXPORT jbyteArray JNICALL Java_app_sinnerscure_bible_LlmNative_write(JNIEnv *env, jclass, jlong h,
                                                                          jint max, jobject listener) {
    jclass cls = env->GetObjectClass(listener);
    jmethodID on_text = env->GetMethodID(cls, "onText", "([B)V");
    std::string out = engine(h)->write(max, [&](const std::string &text) {
        jbyteArray a = array_of(env, text);
        env->CallVoidMethod(listener, on_text, a);
        env->DeleteLocalRef(a);
        if (env->ExceptionCheck()) {
            env->ExceptionClear();
            engine(h)->stop();
        }
    });
    return array_of(env, out);
}

JNIEXPORT void JNICALL Java_app_sinnerscure_bible_LlmNative_stop(JNIEnv *, jclass, jlong h) {
    engine(h)->stop();
}

JNIEXPORT jboolean JNICALL Java_app_sinnerscure_bible_LlmNative_stopped(JNIEnv *, jclass, jlong h) {
    return engine(h)->stopped();
}

JNIEXPORT void JNICALL Java_app_sinnerscure_bible_LlmNative_free(JNIEnv *, jclass, jlong h) {
    delete engine(h);
}
}
