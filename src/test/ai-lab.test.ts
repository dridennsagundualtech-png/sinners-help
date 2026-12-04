// @vitest-environment node
/**
 * AI prompt lab, for CI only (.github/workflows/sinners-cure-ai-lab.yml): runs the reflection
 * model natively with llama.cpp (node-llama-cpp) on sample questions, using the app's own search,
 * prompt and checks, and prints what the person would see. Skipped unless AI_LAB_MODEL is the path
 * of the .gguf file; AI_LAB_LLAMA is where node-llama-cpp is installed (it is not an app dependency).
 */
import { writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { installNodeSearchSource } from "./node-source";
import { retrieve } from "@/lib/counsel/retrieve";
import { counselActions } from "@/lib/counsel/compose";
import {
  checkReflection,
  endsReflection,
  N_PREDICT,
  PREFILL,
  reflectionChat,
  reflectionContext,
  SAMPLING,
  type ChatTurn,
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
  { name: "app", example: true, prefill: PREFILL, temp: SAMPLING.temp },
  { name: "app without the first word", example: true, prefill: "", temp: SAMPLING.temp },
  { name: "app, temp 0.2", example: true, prefill: PREFILL, temp: 0.2 },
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
    const report: string[] = [];
    const log = (s: string) => {
      report.push(s);
      console.log(s);
    };
    const prefix = model.tokenize(chatml(reflectionChat("", [], []).slice(0, 3)), true).length;
    log(`Rules and example: ${prefix} tokens (reused after the first reflection).`);
    for (const q of QUESTIONS) {
      const found = await retrieve(q, { mode: "counsel" });
      const passages = await reflectionContext(found.passages.map((p) => p.key));
      const practices = counselActions(found.topics.map((x) => x.topic)).map((a) => a.label);
      log(`\n## ${q}\nVerses: ${passages.map((p) => p.ref).join("; ")}`);
      for (const v of VARIANTS) {
        const prompt =
          chatml(reflectionChat(q, passages, practices, { example: v.example })) + v.prefill;
        await seq.clearHistory();
        const stop = new AbortController();
        let raw = v.prefill;
        const t0 = Date.now();
        await new LlamaCompletion({ contextSequence: seq }).generateCompletion(prompt, {
          maxTokens: N_PREDICT,
          temperature: v.temp,
          topP: SAMPLING.top_p,
          topK: SAMPLING.top_k,
          repeatPenalty: { penalty: SAMPLING.penalty_repeat, lastTokens: 64 },
          signal: stop.signal,
          stopOnAbortSignal: true,
          onTextChunk: (chunk: string) => {
            raw += chunk;
            if (endsReflection(raw)) stop.abort();
          },
        });
        const out = checkReflection(raw, passages);
        log(
          [
            `\n### ${v.name}: prompt ${model.tokenize(prompt, true).length} tokens, ` +
              `wrote ${model.tokenize(raw).length} tokens in ${Date.now() - t0} ms; ` +
              `dropped ${out.removed} invented, ${out.copied} copied`,
            `RAW: ${raw.trim()}`,
            `SHOWN: ${out.text || "(nothing: the app shows its note instead)"}`,
          ].join("\n"),
        );
      }
    }
    if (process.env["AI_LAB_REPORT"])
      writeFileSync(process.env["AI_LAB_REPORT"], report.join("\n"));
  });
});
