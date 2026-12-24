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

/** The app's page over Chrome's debugging protocol (debug builds allow it). */
let socket;
let calls = 0;
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    if (socket?.readyState !== 1) return reject(new Error("not connected to the app"));
    const id = ++calls;
    const ws = socket;
    const timer = setTimeout(() => end(reject, new Error(`${method} took too long`)), 300_000);
    const end = (how, value) => {
      clearTimeout(timer);
      ws.removeEventListener("message", heard);
      ws.removeEventListener("close", lost);
      how(value);
    };
    const lost = () => end(reject, new Error("the app's page went away"));
    const heard = (e) => {
      const m = JSON.parse(e.data);
      if (m.id === id)
        end(m.error ? reject : resolve, m.error ? new Error(m.error.message) : m.result);
    };
    ws.addEventListener("message", heard);
    ws.addEventListener("close", lost);
    ws.send(JSON.stringify({ id, method, params }));
  });
const connect = async () => {
  const pid = sh(`pidof ${PKG}`).trim();
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch("http://127.0.0.1:9333/json")).json();
  const url = pages.find((p) => p.type === "page").webSocketDebuggerUrl;
  socket?.close();
  const ws = new WebSocket(url);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = () => no(new Error("no connection"));
  });
  socket = ws;
  return true;
};
/** Runs `fn` in the app, as if a person had touched it. */
const run = async (fn, ...args) => {
  const r = await send("Runtime.evaluate", {
    expression: `(${fn})(...${JSON.stringify(args)})`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (r.exceptionDetails)
    throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
/** How many elements match `css` and contain `text`. */
const count = (css, text = "") =>
  run(
    (c, t) => [...document.querySelectorAll(c)].filter((e) => e.textContent.includes(t)).length,
    css,
    text,
  );
const click = (css, text = "") =>
  until(`${css} "${text}"`, () =>
    run(
      (c, t) => {
        const e = [...document.querySelectorAll(c)].find(
          (x) => x.textContent.includes(t) && !x.disabled,
        );
        e?.scrollIntoView({ block: "center" });
        e?.click();
        return !!e;
      },
      css,
      text,
    ),
  );
/** A real touch, which also opens the keyboard. */
const touch = async (css) => {
  const [x, y] = await run((c) => {
    const e = document.querySelector(c);
    e.scrollIntoView({ block: "center" });
    const b = e.getBoundingClientRect();
    return [b.x + b.width / 2, b.y + b.height / 2];
  }, css);
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};

const open = async () => {
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await until("the app's page", async () => (await connect()) && (await count("main")), 60_000);
};
const close = async () => {
  sh(`am force-stop ${PKG}`);
  await sleep(1500);
};
const go = async (route) => {
  await run((r) => (location.hash = r), route);
  await sleep(1200);
};
const hash = () => run(() => location.hash);
const stored = (key) => run((k) => JSON.parse(localStorage.getItem(k)), key);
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

const inFront = () => /ResumedActivity.*sinnerscure/.test(sh("dumpsys activity activities"));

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
  await run(() => {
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
    run(() => /Version ([\d.]+)/.exec(document.body.innerText)?.[1]),
  );
  shot("updated-about");
  return `version ${version}`;
});

await check("Back closes a panel, then goes back, then leaves", async () => {
  await go("/bible");
  await go("/bible?book=JHN&ch=3");
  await click("header button[aria-expanded]");
  await until("the panel", () => count("header [aria-expanded=true]"));
  await sleep(500);
  sh("input keyevent 4");
  await until("the panel to close", async () => !(await count("header [aria-expanded=true]")));
  must((await hash()).includes("JHN"), "left the chapter with the panel open");
  sh("input keyevent 4");
  await until("the list of books", async () => (await hash()) === "#/bible");
  await sleep(500);
  sh("input keyevent 4");
  await until("leaving the app", () => !inFront());
  await open();
});

await check("the screen stays on while reading only", async () => {
  // The app's own window only: the next "Window #" starts another one.
  const flags = () =>
    sh("dumpsys window windows")
      .split(/\n\s*(?=Window #)/)
      .filter((w) => w.split("\n")[0].includes(`${PKG}/`))
      .flatMap((w) => w.split("\n").filter((l) => /KEEP_SCREEN_ON/.test(l)))
      .map((l) => l.trim());
  await go("/more");
  must(!flags().length, `on in More before reading: ${flags().join(" / ")}`);
  await go("/bible?book=JHN&ch=3");
  await until("the screen to be kept on in the Bible", () => flags().length);
  await go("/more");
  await until("the screen to be let go in More", () => !flags().length, 8000).catch(async (e) => {
    const page = `${await hash()} ${await count("main")} ${await run(() => document.querySelector("h1")?.textContent)}`;
    const before = flags().join(" / ");
    await run(() => window.Capacitor.Plugins.Phone.keepAwake({ on: false }));
    await sleep(1500);
    throw new Error(
      `${e.message}; page ${page}; ${before}; asked directly: ${flags().join(" / ") || "off"}`,
    );
  });
});

await check("the keyboard does not cover the note box", async () => {
  await go("/bible?book=JHN&ch=3");
  await click('[id="JHN.3.17"]');
  await click("button", "Note");
  await until("the note box", () => count("textarea"));
  await sleep(500);
  await touch("textarea");
  await sleep(2500);
  shot("note-keyboard");
  const { bottom, height } = await run(() => ({
    bottom: document.querySelector("textarea").getBoundingClientRect().bottom,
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
    await click("label", n);
  const at = new Date(Date.now() + 130_000);
  const [h, m] = sh("date +%H:%M -d @" + Math.floor(at / 1000))
    .trim()
    .split(":");
  await click("label", "The Angelus");
  const field = 'input[aria-label="Time: The Angelus"]';
  await until("its time", () => count(field));
  await run(
    (c, v) => {
      const e = document.querySelector(c);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v);
      for (const type of ["input", "change"]) e.dispatchEvent(new Event(type, { bubbles: true }));
    },
    field,
    `${h}:${m}`,
  );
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
  await click("button", "Save a copy");
  await tapText(/^save$/i);
  await until("the file", () => /sinners-help-.*json/.test(sh("ls /sdcard/Download")));
  const saved = sh("cat /sdcard/Download/sinners-help-*.json");
  must(JSON.parse(saved).data["sc.notes"]["JHN.3.16"] === "He loved me", "the copy lacks the note");
  await run(() => localStorage.removeItem("sc.notes"));
  await click("button", "Choose a copy");
  await sleep(3000);
  shot("choose-copy");
  await tapText(/^sinners-help-.*json/);
  await click("button", "Add to this phone");
  await until("the note", async () => (await stored("sc.notes"))?.["JHN.3.16"] === "He loved me");
  shot("restored");
});

await check("theme and font size follow the phone", async () => {
  await run(() => {
    const s = JSON.parse(localStorage.getItem("sc.settings"));
    localStorage.setItem("sc.settings", JSON.stringify({ ...s, theme: "phone", textScale: 1 }));
  });
  await sleep(5000);
  sh("cmd uimode night yes");
  sh("settings put system font_scale 1.3");
  await close();
  await open();
  const look = () =>
    run(() => [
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
  await click("button", "Alan · male");
  await click("button", "Download (56 MB)");
  await until("the download", () => count("button", "Remove Alan"), 240_000);
  shot("voice-ready");
  const spoke = await run(() =>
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
  must(await count("button", "Begin"), "no welcome screen");
  await click("button", "Begin");
  await sleep(1000);
  must(await count("nav"), "no tabs after Begin");
  shot("today");
});

await check("no crash", () => {
  const log = adb("logcat", "-d", "-b", "crash");
  writeFileSync(`${OUT}/crash.log`, log);
  must(!log.includes(PKG), log.slice(0, 600).replace(/\n/g, " | "));
});

writeFileSync(`${OUT}/results.txt`, results.join("\n"));
writeFileSync(`${OUT}/logcat.txt`, adb("logcat", "-d", "-t", "20000"));
socket?.close();
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
