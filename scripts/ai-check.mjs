// Runs the optional AI (the real model, downloaded from Hugging Face) on a few questions in a
// headless browser against a built copy of the app, and prints each reflection. Used by
// .github/workflows/sinners-cure-ai-check.yml to see how the model writes; not part of the APK.
// Usage: bun run build && npx vite preview --port 4173 & node scripts/ai-check.mjs http://127.0.0.1:4173
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:4173";
const QUESTIONS = [
  "I'm struggling with the sin of lust",
  "How do I forgive someone who hurt me deeply?",
  "I'm anxious about the future",
  "My prayer feels dry and God feels far away",
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto(`${base}/#/counsel`, { waitUntil: "networkidle" });
await page.evaluate(() =>
  localStorage.setItem("sc.counselPrefs", JSON.stringify({ keep: true, autoReflect: false })),
);
await page.reload({ waitUntil: "networkidle" });

const results = [];
for (const [i, q] of QUESTIONS.entries()) {
  await page.goto(`${base}/#/counsel`, { waitUntil: "networkidle" });
  await page.locator("textarea").fill(q);
  await page.locator("form button[type=submit]").click();
  await page.getByText("What Scripture says").waitFor({ timeout: 60000 });
  if (i === 0) {
    const t0 = Date.now();
    await page.getByRole("button", { name: /Download the AI/ }).click();
    await page.getByRole("button", { name: /Write a reflection/ }).waitFor({ timeout: 600000 });
    console.log(
      `download ${(Date.now() - t0) / 1000} s`,
      await page.evaluate(() => localStorage.getItem("sc.ai")),
    );
  }
  const t0 = Date.now();
  await page.getByRole("button", { name: /Write a reflection/ }).click();
  await page
    .waitForFunction(
      () => {
        const t = document.body.innerText;
        return /Written on this phone/.test(t) && !/Stop$/m.test(t)
          ? true
          : /could not write|not downloaded/i.test(t);
      },
      null,
      { timeout: 300000, polling: 1000 },
    )
    .catch(() => console.log("timeout"));
  await page.waitForTimeout(1500);
  const card = await page.locator("section.card-surface").first().innerText();
  const verses = await page.locator("text=Verses used").locator("..").innerText();
  const out = `${q}\n${((Date.now() - t0) / 1000).toFixed(0)} s\n${card}\n${verses}`;
  results.push(out);
  console.log(`\n===== ${out}`);
}
await browser.close();
// One annotation per question so the text can be read from the run page.
for (const r of results)
  console.log(`::notice title=AI reflection::${r.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
