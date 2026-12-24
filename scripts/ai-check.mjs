// Runs the optional AI (the real model, downloaded from Hugging Face) on a few questions in a
// headless browser against a built copy of the app, and prints each reflection. Used by
// .github/workflows/sinners-cure-ai-check.yml to see how the model writes; not part of the APK.
// Usage: bun run build && npx vite preview --port 4173 & node scripts/ai-check.mjs http://127.0.0.1:4173
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:4173";
// Questions that match none of the prepared situations: those are answered with checked notes
// and never reach the AI.
const QUESTIONS = [
  "I feel useless at work and nobody notices me",
  "I failed my exams and my parents are disappointed in me",
  "My best friend stopped talking to me",
  "I want to be kinder to my little brother",
];

// A normal (persistent) profile: a private profile caps storage below the model's size.
// AI_CHECK_CHANNEL=chrome uses an installed Google Chrome instead of Playwright's Chromium.
const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "sc-ai-")), {
  viewport: { width: 390, height: 844 },
  ...(process.env.AI_CHECK_CHANNEL ? { channel: process.env.AI_CHECK_CHANNEL } : {}),
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(`console.${m.type()}:`, m.text().slice(0, 300));
});
await page.addInitScript(() => localStorage.setItem("sc.welcome", '"done"'));
await page.goto(`${base}/#/counsel`, { waitUntil: "networkidle" });
await page.evaluate(() =>
  localStorage.setItem("sc.counselPrefs", JSON.stringify({ keep: true, autoReflect: false })),
);
await page.reload({ waitUntil: "networkidle" });

// The AI is downloaded in Settings (Ask Scripture: privacy and AI → Small AI).
{
  const t0 = Date.now();
  await page.goto(`${base}/#/more/settings`, { waitUntil: "networkidle" });
  const card = page.locator("div.rounded-xl", { hasText: "Small AI" });
  await card.getByRole("button", { name: /Download/ }).click();
  for (;;) {
    const text = await card.innerText();
    if (/Downloaded/.test(text)) break;
    const mb = /(\d+) \/ (\d+) MB/.exec(text);
    console.log(
      `download: ${mb ? `${mb[1]} of ${mb[2]} MB` : text.replace(/\s+/g, " ").slice(-200)}`,
    );
    if (/Try again/.test(text) || Date.now() - t0 > 900000) throw new Error("download failed");
    await page.waitForTimeout(10000);
  }
  console.log(
    `download ${(Date.now() - t0) / 1000} s`,
    await page.evaluate(() => localStorage.getItem("sc.ai")),
  );
}

const results = [];
for (const q of QUESTIONS) {
  await page.goto(`${base}/#/counsel`, { waitUntil: "networkidle" });
  await page.locator("textarea").fill(q);
  await page.locator("form button[type=submit]").click();
  await page.getByText("What Scripture says").waitFor({ timeout: 60000 });
  if (!(await page.getByRole("button", { name: /Write a reflection/ }).isVisible())) {
    console.log(`"${q}": answered with checked notes, no AI`);
    continue;
  }
  const t0 = Date.now();
  await page.getByRole("button", { name: /Write a reflection/ }).click();
  // Notes when each phase ends: opening the model (first question only), reading the prompt,
  // then writing until the Stop button goes away.
  let opened = t0;
  let read = t0;
  for (;;) {
    const now = Date.now();
    const text = await page.evaluate(() => document.body.innerText);
    if (/Opening the AI/.test(text)) opened = now;
    if (/Reading the verses/.test(text)) read = now;
    const writing = await page.getByRole("button", { name: /^Stop$/ }).isVisible();
    if (/could not write|not downloaded/i.test(text)) break;
    if (/Written on this phone/.test(text) && !writing) break;
    if (now - t0 > 600000) {
      console.log("timeout");
      break;
    }
    await page.waitForTimeout(250);
  }
  read = Math.max(read, opened);
  await page.waitForTimeout(1500);
  const card = await page.locator("section.card-surface").first().innerText();
  // A reflection that names verses lists them in its own card; otherwise they come after it.
  const after = page.locator("text=Verses used").locator("..");
  const verses = (await after.count()) ? await after.first().innerText() : "";
  if (!/\d+:\d+/.test(card + verses)) {
    console.log(`::error title=AI reflection::no verses listed for "${q}"`);
    process.exitCode = 1;
  }
  const sec = (a, b) => ((b - a) / 1000).toFixed(0);
  const timing = `open ${sec(t0, opened)} s, read ${sec(opened, read)} s, write ${sec(read, Date.now())} s`;
  const out = `${q}\n${timing}\n${card}\n${verses}`;
  results.push(out);
  console.log(`\n===== ${out}`);
}
await ctx.close();
// One annotation per question so the text can be read from the run page.
for (const r of results)
  console.log(`::notice title=AI reflection::${r.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
