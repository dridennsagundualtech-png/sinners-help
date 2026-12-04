#include "llm_engine.h"

#include <algorithm>
#include <cstdint>
#include <ctime>
#include <mutex>

#include "llama.h"

namespace {
std::once_flag backend_once;

std::vector<llama_token> tokenize(const llama_vocab *vocab, const std::string &text, bool add_start) {
    int n = -llama_tokenize(vocab, text.data(), (int32_t)text.size(), nullptr, 0, add_start, true);
    std::vector<llama_token> out(std::max(n, 0));
    if (n > 0)
        llama_tokenize(vocab, text.data(), (int32_t)text.size(), out.data(), n, add_start, true);
    return out;
}

bool is_space(char c) { return c == ' ' || c == '\t' || c == '\n' || c == '\r'; }
}  // namespace

bool ends_sentence(const std::string &text) {
    if (text.find('\n') != std::string::npos || text.find("<|") != std::string::npos) return true;
    size_t end = text.size();
    while (end > 0 && is_space(text[end - 1])) end--;
    // Skip closing quotes and brackets: " ) and the UTF-8 curly quotes ” ’ (E2 80 9D / E2 80 99).
    while (end > 0) {
        char c = text[end - 1];
        if (c == '"' || c == ')') {
            end--;
        } else if (end >= 3 && (unsigned char)text[end - 3] == 0xE2 && (unsigned char)text[end - 2] == 0x80 &&
                   ((unsigned char)c == 0x9D || (unsigned char)c == 0x99)) {
            end -= 3;
        } else {
            break;
        }
    }
    if (end == 0) return false;
    char last = text[end - 1];
    if (last != '.' && last != '!' && last != '?') return false;
    int words = 0;
    bool in_word = false;
    for (char c : text) {
        if (is_space(c)) {
            in_word = false;
        } else if (!in_word) {
            in_word = true;
            words++;
        }
    }
    return words >= 3;
}

size_t utf8_complete(const std::string &bytes) {
    size_t n = bytes.size();
    // Look back over at most three continuation bytes for the start of the last character.
    for (size_t back = 1; back <= 4 && back <= n; back++) {
        unsigned char c = bytes[n - back];
        if ((c & 0xC0) == 0x80) continue;
        size_t len = c < 0x80 ? 1 : (c >> 5) == 0x6 ? 2 : (c >> 4) == 0xE ? 3 : (c >> 3) == 0x1E ? 4 : 1;
        return back >= len ? n : n - back;
    }
    return n;
}

LlmEngine *LlmEngine::load(const std::string &path, int n_ctx, int n_threads, std::string &error) {
    std::call_once(backend_once, [] { llama_backend_init(); });
    auto mparams = llama_model_default_params();
    llama_model *model = llama_model_load_from_file(path.c_str(), mparams);
    if (!model) {
        error = "Could not open the model file.";
        return nullptr;
    }
    auto cparams = llama_context_default_params();
    cparams.n_ctx = n_ctx;
    cparams.n_batch = 512;
    cparams.n_threads = n_threads;
    cparams.n_threads_batch = n_threads;
    llama_context *ctx = llama_init_from_model(model, cparams);
    if (!ctx) {
        llama_model_free(model);
        error = "Not enough memory to start the AI.";
        return nullptr;
    }
    auto *e = new LlmEngine();
    e->model = model;
    e->ctx = ctx;
    e->vocab = llama_model_get_vocab(model);
    e->n_batch = (int)cparams.n_batch;
    e->batch = llama_batch_ext_init(ctx);
    llama_set_abort_callback(
        ctx, [](void *data) { return static_cast<LlmEngine *>(data)->stopping.load(); }, e);
    e->begin(Sampling{});
    return e;
}

LlmEngine::~LlmEngine() {
    if (batch) llama_batch_ext_free(batch);
    if (sampler) llama_sampler_free(sampler);
    if (ctx) llama_free(ctx);
    if (model) llama_model_free(model);
}

int LlmEngine::context_size() const { return (int)llama_n_ctx(ctx); }

int LlmEngine::count_tokens(const std::string &text) const {
    return (int)tokenize(vocab, text, llama_vocab_get_add_bos(vocab)).size();
}

void LlmEngine::begin(const Sampling &s) {
    if (sampler) llama_sampler_free(sampler);
    sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(sampler, llama_sampler_init_penalties(llama_vocab_n_tokens(vocab), 64, s.penalty_repeat, 0.0f, 0.0f));
    llama_sampler_chain_add(sampler, llama_sampler_init_top_k(s.top_k));
    llama_sampler_chain_add(sampler, llama_sampler_init_top_p(s.top_p, 1));
    llama_sampler_chain_add(sampler, llama_sampler_init_temp(s.temp));
    llama_sampler_chain_add(sampler, llama_sampler_init_dist((uint32_t)time(nullptr)));
    first_read = true;
    stopping.store(false);
}

bool LlmEngine::decode(const std::vector<int> &tokens, std::string &error) {
    if ((int)(memory.size() + tokens.size()) > context_size()) {
        error = "The question and verses are too long for the AI.";
        return false;
    }
    for (size_t at = 0; at < tokens.size(); at += n_batch) {
        size_t n = std::min(tokens.size() - at, (size_t)n_batch);
        llama_batch_ext_clear(batch);
        for (size_t i = 0; i < n; i++) {
            int32_t idx = llama_batch_ext_add_token(batch, 0, tokens[at + i]);
            llama_pos pos = (llama_pos)(memory.size() + i);
            llama_batch_ext_set_pos(batch, idx, &pos);
        }
        llama_batch_ext_set_output_logits(batch, (int32_t)n - 1, true);
        int32_t rc = llama_process(ctx, LLAMA_PROCESS_TYPE_DECODE, batch);
        if (rc != 0) {
            // Stopped or failed part way: forget what is in memory so the next read starts clean.
            llama_memory_clear(llama_get_memory(ctx), true);
            memory.clear();
            error = rc == 2 ? "Stopped" : "The AI could not read the text.";
            return false;
        }
        memory.insert(memory.end(), tokens.begin() + at, tokens.begin() + at + n);
    }
    return true;
}

bool LlmEngine::read(const std::string &text, std::string &error) {
    if (stopping.load()) {
        error = "Stopped";
        return false;
    }
    std::vector<llama_token> tokens = tokenize(vocab, text, first_read && llama_vocab_get_add_bos(vocab));
    if (first_read) {
        first_read = false;
        // Keep what the last reflection left in memory as far as it matches; read at least one
        // token again so there are fresh logits to continue from.
        size_t keep = 0;
        size_t limit = std::min(memory.size(), tokens.empty() ? 0 : tokens.size() - 1);
        while (keep < limit && memory[keep] == tokens[keep]) keep++;
        if (!llama_memory_seq_rm(llama_get_memory(ctx), 0, (llama_pos)keep, -1)) {
            llama_memory_clear(llama_get_memory(ctx), true);
            keep = 0;
        }
        memory.resize(keep);
        tokens.erase(tokens.begin(), tokens.begin() + keep);
    }
    for (llama_token t : tokens) llama_sampler_accept(sampler, t);
    return decode(std::vector<int>(tokens.begin(), tokens.end()), error);
}

std::string LlmEngine::write(int max, const std::function<void(const std::string &)> &on_text) {
    std::string bytes;
    std::string text;
    for (int i = 0; i < max && !stopping.load(); i++) {
        llama_token t = llama_sampler_sample(sampler, ctx, -1);
        if (llama_vocab_is_eog(vocab, t)) break;
        char buf[256];
        int n = llama_token_to_piece(vocab, t, buf, sizeof(buf), 0, true);
        std::string error;
        if (!decode({t}, error)) break;
        if (n > 0) bytes.append(buf, n);
        text = bytes.substr(0, utf8_complete(bytes));
        on_text(text);
        if (ends_sentence(text)) break;
    }
    return text;
}
