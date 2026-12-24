/**
 * Tries the real APK on an Android emulator (.github/workflows/sinners-help-android-check.yml):
 * what a browser cannot show, such as updating from an older build with everything kept, the Back
 * button, notifications, the screen lock, saving and restoring a copy, the phone's theme and font
 * size, the keyboard, and downloading a voice.
 *
 *   node scripts/android-check.mjs <old.apk> <new.apk> <folder for screenshots>
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { _android as android } from "playwright";

const [, , OLD, NEW, OUT = "android-check"] = process.argv;
const PKG = "app.sinnerscure.bible";
mkdirSync(OUT, { recursive: true });

const adb = (...a) =>
  execFileSync("adb", a, { encoding: "utf8", maxBuffer: 1 << 28, timeout: 120_000 });
const sh = (cmd) => adb("shell", cmd);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 20_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.resolve()
      .then(fn)
      .catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await sleep(500);
  }
};
let shots = 0;
const shot = (name) =>
  writeFileSync(
    `${OUT}/${String(++shots).padStart(2, "0")}-${name}.png`,
    execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1 << 28 }),
  );

const [device] = await android.devices();
let page;
const open = async () => {
  sh(`am start -W -n ${PKG}/.MainActivity`);
  // After a restart the old WebView may still be listed: take the one of the running process.
  page = await until(
    "the app's page",
    async () => {
      const pid = Number(sh(`pidof ${PKG}`).trim());
      const view = device.webViews().find((w) => w.pid() === pid);
      const p = await view?.page();
      return p && (await p.evaluate(() => !!document.querySelector("main"))) ? p : null;
    },
    60_000,
  );
  page.setDefaultTimeout(15_000);
};
const close = async () => {
  sh(`am force-stop ${PKG}`);
  await sleep(1500);
};
const go = async (route) => {
  await page.evaluate((r) => (location.hash = r), route);
  await sleep(1200);
};
const hash = () => page.evaluate(() => location.hash);
const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
/** Taps something of Android's own screens by its text. */
const tapText = (re, ms = 20_000) =>
  until(
    `a button like ${re}`,
    () => {
      sh("uiautomator dump /sdcard/ui.xml");
      for (const node of sh("cat /sdcard/ui.xml").match(/<node [^>]*>/g) ?? []) {
        const label =
          /text="([^"]*)"/.exec(node)?.[1] || /content-desc="([^"]*)"/.exec(node)?.[1] || "";
        const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
        if (!re.test(label) || !b) continue;
        sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`);
        return true;
      }
      return false;
    },
    ms,
  );

const results = [];
const check = async (name, fn) => {
  let line;
  try {
    const note = await fn();
    line = `PASS ${name}${note ? `: ${note}` : ""}`;
  } catch (e) {
    line = `FAIL ${name}: ${String(e.message).split("\n")[0]}`;
    try {
      shot(`failed-${name.replace(/\W+/g, "-")}`);
    } catch {
      /* the emulator may be gone */
    }
  }
  console.log(line);
  results.push(line);
};
const must = (ok, why) => {
  if (!ok) throw new Error(why);
};

await check("updating keeps everything", async () => {
  adb("install", "-r", OLD);
  await open();
  await page.evaluate(() => {
    const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    put("sc.notes", { "JHN.3.16": "He loved me" });
    put("sc.highlights", { "JHN.3.16": "yellow" });
    put("sc.settings", { theme: "light", textScale: 1.15, voice: "alan" });
  });
  await sleep(6000); // the WebView writes to disk a little later
  await close();
  adb("install", "-r", NEW);
  await open();
  must((await stored("sc.notes"))?.["JHN.3.16"] === "He loved me", "the note is gone");
  must(
    (await stored("sc.welcome")) === null,
    "shows the welcome screen to someone who had the app",
  );
  await go("/more/about");
  const version = await until("the version", () =>
    page.evaluate(() => /Version ([\d.]+)/.exec(document.body.innerText)?.[1]),
  );
  shot("updated-about");
  return `version ${version}`;
});

await check("Back closes a panel, then goes back, then leaves", async () => {
  await go("/bible");
  await go("/bible?book=JHN&ch=3");
  await page.click("header button[aria-expanded]");
  sh("input keyevent 4");
  await sleep(700);
  must((await hash()).includes("JHN"), "left the chapter with the panel open");
  must((await page.locator("header [aria-expanded=true]").count()) === 0, "the panel stayed open");
  sh("input keyevent 4");
  await sleep(900);
  must((await hash()) === "#/bible", `went to ${await hash()}`);
  sh("input keyevent 4");
  await sleep(1500);
  must(!/ResumedActivity.*sinnerscure/.test(sh("dumpsys activity activities")), "did not leave");
  await open();
});

await check("the screen stays on while reading only", async () => {
  const on = () => /KEEP_SCREEN_ON/.test(sh(`dumpsys window windows | grep -A40 "${PKG}/"`));
  await go("/bible?book=JHN&ch=3");
  must(on(), "off in the Bible");
  await go("/more");
  must(!on(), "still on in More");
});

await check("the keyboard does not cover the note box", async () => {
  await go("/bible?book=JHN&ch=3");
  await page.locator('[id="JHN.3.17"]').click();
  await page.click('button:has-text("Note")');
  const box = page.locator("textarea");
  await box.tap();
  await sleep(2500);
  shot("note-keyboard");
  const { bottom, height } = await box.evaluate((e) => ({
    bottom: e.getBoundingClientRect().bottom,
    height: window.visualViewport.height,
  }));
  must(/mInputShown=true/.test(sh("dumpsys input_method")), "the keyboard did not open");
  must(
    bottom <= height + 1,
    `box ends at ${Math.round(bottom)}, visible height ${Math.round(height)}`,
  );
  sh("input keyevent 4");
  await sleep(800);
});

await check("reminders arrive and open their prayer", async () => {
  sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  await go("/more/settings?open=reminders");
  for (const n of ["Today's Mass and verse", "The hour of mercy", "The Holy Rosary"])
    await page.locator("label", { hasText: n }).first().click();
  const at = new Date(Date.now() + 130_000);
  const [h, m] = sh("date +%H:%M -d @" + Math.floor(at / 1000))
    .trim()
    .split(":");
  await page.locator("label", { hasText: "The Angelus" }).first().click();
  await page.fill('input[aria-label="Time: The Angelus"]', `${h}:${m}`);
  await sleep(6000);
  must((await hash()).includes("settings"), "left Settings");
  must(
    /ResumedActivity.*sinnerscure/.test(sh("dumpsys activity activities")),
    "opened another screen",
  );
  const waiting = sh(`dumpsys alarm | grep -c "tag=.*${PKG}" || true`).trim();
  shot("reminders");
  sh("input keyevent 3");
  const seen = await until(
    "the notification",
    () =>
      /Angelus|Regina Caeli/.test(sh(`dumpsys notification --noredact | grep -A60 "pkg=${PKG}"`)),
    200_000,
  );
  sh("cmd statusbar expand-notifications");
  await sleep(1500);
  shot("notification");
  await tapText(/Angelus|Regina Caeli/);
  await sleep(2500);
  must(/angelus|regina/.test(await hash()), `opened ${await hash()}`);
  return `${waiting} alarms waiting, shown ${seen}`;
});

await check("saving a copy and restoring it", async () => {
  sh("rm -f /sdcard/Download/sinners-help-*.json");
  await go("/more/backup");
  await page.click('button:has-text("Save a copy")');
  await tapText(/^save$/i);
  await until("the file", () => /sinners-help-.*json/.test(sh("ls /sdcard/Download")));
  const saved = sh("cat /sdcard/Download/sinners-help-*.json");
  must(JSON.parse(saved).data["sc.notes"]["JHN.3.16"] === "He loved me", "the copy lacks the note");
  await page.evaluate(() => localStorage.removeItem("sc.notes"));
  await page.click('button:has-text("Choose a copy")');
  await sleep(3000);
  shot("choose-copy");
  await tapText(/^sinners-help-.*json/);
  await page.click('button:has-text("Add to this phone")');
  must((await stored("sc.notes"))["JHN.3.16"] === "He loved me", "the note did not come back");
  shot("restored");
});

await check("theme and font size follow the phone", async () => {
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("sc.settings"));
    localStorage.setItem("sc.settings", JSON.stringify({ ...s, theme: "phone", textScale: 1 }));
  });
  await sleep(5000);
  sh("cmd uimode night yes");
  sh("settings put system font_scale 1.3");
  await close();
  await open();
  const look = () =>
    page.evaluate(() => [
      document.documentElement.classList.contains("dark"),
      document.documentElement.style.getPropertyValue("--text-scale"),
      getComputedStyle(document.documentElement).fontSize,
    ]);
  const big = await look();
  await go("/");
  shot("dark-large");
  must(big[0] === true, "not dark");
  must(Math.abs(Number(big[1]) - 1.3) < 0.02, `text scale ${big[1]}`);
  must(Math.abs(parseFloat(big[2]) - 20.8) < 0.5, `the words are ${big[2]}`);
  sh("cmd uimode night no");
  sh("settings put system font_scale 1.0");
  await sleep(4000);
  await open();
  must((await look())[0] === false, "stayed dark");
});

await check("downloading a voice, then speaking with it", async () => {
  await go("/more/settings?open=voice");
  await page.locator("button", { hasText: "Alan · male" }).click();
  await page.locator("button", { hasText: "Download (56 MB)" }).click();
  await until("the download", () => page.locator("text=Remove Alan").count(), 240_000);
  shot("voice-ready");
  const spoke = await page.evaluate(() =>
    Promise.race([
      window.Capacitor.Plugins.NaturalVoice.speak({
        chunks: ["In the beginning."],
        voice: "alan",
        speed: 1,
        tag: "x",
      }),
      new Promise((r) => setTimeout(() => r("too slow here"), 90_000)),
    ]),
  );
  return JSON.stringify(spoke);
});

await check("first opening", async () => {
  adb("uninstall", PKG);
  adb("install", NEW);
  await open();
  await sleep(1500);
  shot("welcome");
  must(await page.locator('button:has-text("Begin")').count(), "no welcome screen");
  await page.click('button:has-text("Begin")');
  await sleep(1000);
  must(await page.locator("nav").count(), "no tabs after Begin");
  shot("today");
});

await check("no crash", () => {
  const log = adb("logcat", "-d", "-b", "crash");
  writeFileSync(`${OUT}/crash.log`, log);
  must(!log.includes(PKG), log.slice(0, 600).replace(/\n/g, " | "));
});

writeFileSync(`${OUT}/results.txt`, results.join("\n"));
await device.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
