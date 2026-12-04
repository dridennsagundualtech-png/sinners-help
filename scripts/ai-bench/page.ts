/**
 * Runs in the browser (served by the Vite dev server, imported by run.mjs): times how fast a
 * GGUF model reads the app's real reflection prompt and writes with wllama. Not part of the app.
 */
import { Wllama } from "@wllama/wllama";
import single from "@wllama/wllama/esm/single-thread/wllama.wasm?url";
import multi from "@wllama/wllama/esm/multi-thread/wllama.wasm?url";
import { reflectionChat } from "../../src/lib/counsel/llm";

const PASSAGES = [
  {
    key: "MAT.6.31-34",
    ref: "Matthew 6:31-34",
    text: "Therefore, do not choose to be anxious, saying: ‘What shall we eat, and what shall we drink, and with what shall we be clothed?’ For the Gentiles seek all these things. Yet your Father knows that you need all these things. Therefore, seek first the kingdom of God and his justice, and all these things shall be added to you as well. Therefore, do not be anxious about tomorrow; for the future day will be anxious for itself. Sufficient for the day is its evil.",
  },
  {
    key: "PHP.4.6-7",
    ref: "Philippians 4:6-7",
    text: "Be anxious about nothing. But in all things, with prayer and supplication, with acts of thanksgiving, let your petitions be made known to God. And so shall the peace of God, which exceeds all understanding, guard your hearts and minds in Christ Jesus.",
  },
  {
    key: "1PE.5.7",
    ref: "1 Peter 5:7",
    text: "Cast all your cares upon him, for he takes care of you.",
  },
];

export async function bench(url: string, threads: number) {
  const w = new Wllama(
    { "single-thread/wllama.wasm": single, "multi-thread/wllama.wasm": multi },
    { suppressNativeLog: true },
  );
  const t0 = performance.now();
  const blob = await (await fetch(url)).blob();
  const t1 = performance.now();
  await w.loadModel([blob], { n_ctx: 2048, n_threads: threads });
  const t2 = performance.now();
  const chat = reflectionChat("I'm anxious about the future", PASSAGES, ["Pray the Rosary"]);
  // The real model needs about 800 tokens; the cap only matters for odd test models.
  const tokens = (await w.tokenize(await w.formatChat(chat, true), true)).slice(0, 1900);
  await w.samplingInit({ temp: 0.35 });
  await w.decode(tokens, {});
  const t3 = performance.now();
  let n = 0;
  for (; n < 48; n++) {
    const { token } = await w.samplingSample();
    if (w.isTokenEOG(token)) break;
    await w.samplingAccept([token]);
    await w.decode([token], {});
  }
  const t4 = performance.now();
  const out = {
    mb: Math.round(blob.size / 1048576),
    multithread: w.isMultithread(),
    isolated: globalThis.crossOriginIsolated,
    downloadS: Math.round((t1 - t0) / 1000),
    loadS: Math.round((t2 - t1) / 1000),
    promptTokens: tokens.length,
    promptTokPerS: +(tokens.length / ((t3 - t2) / 1000)).toFixed(1),
    writeTokPerS: +(n / ((t4 - t3) / 1000)).toFixed(1),
  };
  await w.exit();
  return out;
}
