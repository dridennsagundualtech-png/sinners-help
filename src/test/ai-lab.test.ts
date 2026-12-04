// @vitest-environment node
/**
 * AI prompt lab, for CI only (.github/workflows/sinners-cure-ai-lab.yml): runs the reflection
 * model natively with llama.cpp (node-llama-cpp) on sample questions, using the app's own search,
 * prompt, guided writing and checks, and prints what the person would see. Skipped unless
 * AI_LAB_MODEL is the path of the .gguf file; AI_LAB_LLAMA is where node-llama-cpp is installed
 * (it is not an app dependency).
 */
import { writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { installNodeSearchSource } from "./node-source";
import { retrieve } from "@/lib/counsel/retrieve";
import { counselActions } from "@/lib/counsel/compose";
import {
  checkReflection,
  guidedReflection,
  reflectionChat,
  reflectionContext,
  SAMPLING,
  VERSE_WORDS,
  type ChatTurn,
  type ModelWriter,
} from "@/lib/counsel/llm";

const MODEL = process.env["AI_LAB_MODEL"];
const QUESTIONS = [
  "I'm struggling with the sin of lust",
  "How do I forgive someone who hurt me deeply?",
  "I'm anxious about the future",
  "My prayer feels dry and God feels far away",
  "My mother died last month and I can't stop crying",
  "I keep lying to my parents",
  "Nag-aalala ako sa pera at trabaho",
  "I feel like God could never forgive what I did",
];
const VARIANTS = [
  { name: "app", words: VERSE_WORDS, temp: SAMPLING.temp },
  { name: "verses cut at 35 words", words: 35, temp: SAMPLING.temp },
  { name: "temp 0.2", words: VERSE_WORDS, temp: 0.2 },
];

/** SmolLM2's chat template (ChatML), as llama.cpp applies it in the app. */
const chatml = (turns: ChatTurn[]) =>
  turns.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join("") +
  "<|im_start|>assistant\n";

describe.skipIf(!MODEL)("AI prompt lab", () => {
  it("writes reflections", { timeout: 1_800_000 }, async () => {
    await installNodeSearchSource();
    const lib = process.env["AI_LAB_LLAMA"] ?? "node-llama-cpp";
    const { getLlama, LlamaCompletion } = await import(/* @vite-ignore */ lib);
    const llama = await getLlama({ gpu: false, build: "never" });
    const model = await llama.loadModel({ modelPath: MODEL });
    const context = await model.createContext({ contextSize: 2048 });
    const seq = context.getSequence();
    const completion = new LlamaCompletion({ contextSequence: seq });
    const report: string[] = [];
    const log = (s: string) => {
      report.push(s);
      console.log(s);
    };
    const prefix = model.tokenize(chatml(reflectionChat("", [], []).slice(0, 1)), true).length;
    log(`Rules: ${prefix} tokens (reused after the first reflection).`);
    for (const q of QUESTIONS) {
      const found = await retrieve(q, { mode: "counsel" });
      const passages = await reflectionContext(found.passages.map((p) => p.key));
      const practices = counselActions(found.topics.map((x) => x.topic)).map((a) => a.label);
      log(`\n## ${q}\nVerses: ${passages.map((p) => p.ref).join("; ")}`);
      for (const v of VARIANTS) {
        const prompt = chatml(reflectionChat(q, passages, practices, v.words));
        await seq.clearHistory();
        let text = "";
        const writer: ModelWriter = {
          async read(t) {
            text += t;
          },
          async write(max, done, onText) {
            const stop = new AbortController();
            let out = "";
            await completion.generateCompletion(text, {
              maxTokens: max,
              temperature: v.temp,
              topP: SAMPLING.top_p,
              topK: SAMPLING.top_k,
              repeatPenalty: { penalty: SAMPLING.penalty_repeat, lastTokens: 64 },
              signal: stop.signal,
              stopOnAbortSignal: true,
              onTextChunk: (chunk: string) => {
                out += chunk;
                onText(out);
                if (done(out)) stop.abort();
              },
            });
            text += out;
            return out;
          },
        };
        const t0 = Date.now();
        const raw = await guidedReflection(writer, prompt, passages, () => {});
        const out = checkReflection(raw, passages);
        log(
          [
            `\n### ${v.name}: prompt ${model.tokenize(prompt, true).length} tokens, ` +
              `wrote ${model.tokenize(raw).length} tokens in ${Date.now() - t0} ms; ` +
              `dropped ${out.removed} invented, ${out.copied} copied, ${out.offLimits} off limits`,
            `RAW: ${raw}`,
            `SHOWN: ${out.text || "(nothing: the app shows its note instead)"}`,
          ].join("\n"),
        );
      }
    }
    if (process.env["AI_LAB_REPORT"])
      writeFileSync(process.env["AI_LAB_REPORT"], report.join("\n"));
  });
});
