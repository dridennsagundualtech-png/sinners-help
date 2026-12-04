// Checks the native AI engine (android/app/src/main/cpp/llm_engine.cpp) off the phone:
//   engine-test <model.gguf>
// Runs the text rules, then writes a guided reflection twice (the second reuses memory) and
// prints the speed. Built and run by .github/workflows/sinners-cure-native-ai.yml.
#include <cassert>
#include <chrono>
#include <cstdio>
#include <string>

#include "llm_engine.h"

using Clock = std::chrono::steady_clock;

static double secs(Clock::time_point a) {
    return std::chrono::duration<double>(Clock::now() - a).count();
}

int main(int argc, char **argv) {
    assert(!ends_sentence("Hi."));
    assert(ends_sentence("you are loved."));
    assert(ends_sentence("he said \"go now.\""));
    assert(ends_sentence("he said \xE2\x80\x9Cgo now.\xE2\x80\x9D"));
    assert(ends_sentence("a\nb"));
    assert(ends_sentence("x <|im_end"));
    assert(!ends_sentence("you are loved"));
    assert(utf8_complete("ab\xE2\x80") == 2);
    assert(utf8_complete("ab\xE2\x80\x9D") == 5);
    assert(utf8_complete("ab") == 2);
    if (argc < 2) {
        printf("rules ok\n");
        return 0;
    }

    std::string err;
    auto t0 = Clock::now();
    LlmEngine *eng = LlmEngine::load(argv[1], 2048, 4, err);
    if (!eng) {
        printf("load failed: %s\n", err.c_str());
        return 1;
    }
    printf("loaded in %.1f s, context %d\n", secs(t0), eng->context_size());
    const std::string prompt =
        "<|im_start|>system\nYou are a gentle Catholic guide. Answer only from the Bible verses given. "
        "Write in English, in 3 to 5 short sentences, speaking to the person as 'you'.<|im_end|>\n"
        "<|im_start|>user\nMy situation: I can't stop worrying about money and my job.\n\nBible verses:\n"
        "Matthew 6:25-27: \"Therefore, I say to you, do not be anxious about your life, as to what you "
        "will eat, nor about your body, as to what you will wear.\"\n"
        "Philippians 4:6-7: \"Be not anxious about anything. But in all things, with prayer and "
        "supplication, with acts of thanksgiving, let your petitions be made known to God.\"\n\n"
        "Tell me in simple words what each verse means for my situation.<|im_end|>\n"
        "<|im_start|>assistant\n";
    const char *leads[] = {"Matthew 6:25-27 tells you that", " Philippians 4:6-7 reminds you that",
                           " Today, you can"};
    for (int round = 0; round < 2; round++) {
        eng->begin({});
        auto r0 = Clock::now();
        if (!eng->read(prompt, err)) {
            printf("read failed: %s\n", err.c_str());
            return 1;
        }
        double read_s = secs(r0);
        std::string all;
        int pieces = 0;
        auto w0 = Clock::now();
        for (const char *lead : leads) {
            if (!eng->read(lead, err)) {
                printf("read failed: %s\n", err.c_str());
                return 1;
            }
            std::string out = eng->write(48, [&](const std::string &) { pieces++; });
            all += std::string(lead) + " " + out;
        }
        printf("round %d: read prompt %.1f s, wrote %d tokens in %.1f s\n%s\n\n", round, read_s, pieces,
               secs(w0), all.c_str());
    }
    eng->stop();
    assert(!eng->read("more", err) && err == "Stopped");
    delete eng;
    printf("ok\n");
    return 0;
}
