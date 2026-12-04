// Compares how fast model files run in a browser with wllama, one thread (as on a phone without
// cross-origin isolation) and, for the first file, with isolation and several threads.
// Usage: npx vite --port 5174 & node scripts/ai-bench/run.mjs http://127.0.0.1:5174
// Used by .github/workflows/sinners-cure-ai-bench.yml; not part of the app.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:5174";
const HF = "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/";
const FILES = [
  "SmolLM2-360M-Instruct-Q4_K_M.gguf",
  "SmolLM2-360M-Instruct-Q4_0.gguf",
  "SmolLM2-360M-Instruct-Q8_0.gguf",
];

const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "sc-bench-")), {
  ...(process.env.AI_CHECK_CHANNEL ? { channel: process.env.AI_CHECK_CHANNEL } : {}),
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
const results = [];
async function run(file, threads, isolate) {
  await page.unroute("**/*");
  if (isolate)
    await page.route(`${base}/**`, async (route) => {
      const res = await route.fetch();
      await route.fulfill({
        response: res,
        headers: {
          ...res.headers(),
          "cross-origin-opener-policy": "same-origin",
          "cross-origin-embedder-policy": "require-corp",
          "cross-origin-resource-policy": "same-origin",
        },
      });
    });
  await page.goto(`${base}/robots.txt`);
  try {
    const r = await page.evaluate(
      ([url, n]) => import("/scripts/ai-bench/page.ts").then((m) => m.bench(url, n)),
      [HF + file, threads],
    );
    const line = { file, threads, ...r };
    console.log(JSON.stringify(line));
    results.push(line);
  } catch (e) {
    console.log(file, threads, "failed:", String(e).slice(0, 300));
  }
}
for (const f of FILES) await run(f, 1, false);
await run(FILES[0], 4, true);
await ctx.close();
for (const r of results)
  console.log(
    `::notice title=${r.file} ${r.multithread ? `${r.threads} threads` : "1 thread"}::` +
      `read ${r.promptTokPerS} tok/s, write ${r.writeTokPerS} tok/s, ${r.mb} MB, load ${r.loadS} s`,
  );
