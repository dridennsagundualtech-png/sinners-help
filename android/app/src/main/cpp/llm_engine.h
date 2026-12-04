// The larger optional AI for Ask Scripture: llama.cpp run natively, the same way the app runs
// the small model in the WebView (src/lib/counsel/llm.ts): the app reads text into the model's
// memory and the model writes one sentence at a time. Plain C++ so it can be tested off the phone.
#pragma once

#include <atomic>
#include <functional>
#include <string>
#include <vector>

struct llama_model;
struct llama_context;
struct llama_vocab;
struct llama_sampler;
struct llama_batch_ext;

class LlmEngine {
public:
    struct Sampling {
        float temp = 0.35f;
        float top_p = 0.9f;
        int top_k = 40;
        float penalty_repeat = 1.15f;
    };

    // Returns nullptr and sets `error` if the model cannot be opened.
    static LlmEngine *load(const std::string &path, int n_ctx, int n_threads, std::string &error);
    ~LlmEngine();

    int context_size() const;
    // Tokens in `text`, counting the start token when the model wants one.
    int count_tokens(const std::string &text) const;

    // Starts a new reflection: resets the sampler, and the next read keeps whatever matches the
    // start of what is already in memory.
    void begin(const Sampling &sampling);
    // Puts text into the model's memory. False if stopped or it does not fit (`error` says).
    bool read(const std::string &text, std::string &error);
    // Writes until the sentence ends, a new line or chat marker appears, `max` tokens, or the end
    // of the answer. Calls `on_text` with the text so far (whole UTF-8 characters only).
    std::string write(int max, const std::function<void(const std::string &)> &on_text);

    // Safe from another thread: stops read() or write() as soon as possible.
    void stop() { stopping.store(true); }
    bool stopped() const { return stopping.load(); }

private:
    LlmEngine() = default;
    bool decode(const std::vector<int> &tokens, std::string &error);

    llama_model *model = nullptr;
    llama_context *ctx = nullptr;
    const llama_vocab *vocab = nullptr;
    llama_sampler *sampler = nullptr;
    llama_batch_ext *batch = nullptr;
    int n_batch = 512;
    std::vector<int> memory;
    bool first_read = true;
    std::atomic<bool> stopping{false};
};

// Whether the model has finished its sentence: a new line or chat marker, or ends in . ! ? (maybe
// followed by a quote or bracket) after at least three words. Same rule as endsSentence in llm.ts.
bool ends_sentence(const std::string &text);
// The longest start of `bytes` that is whole UTF-8 characters.
size_t utf8_complete(const std::string &bytes);
