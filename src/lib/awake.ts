/**
 * The screen stays on while praying or reading (Settings: stayAwake), until ten minutes pass
 * without a touch, so a phone left on the table does not run down. Reading aloud counts as use.
 */
import { useEffect } from "react";
import { keepAwake } from "./phone";
import { useSettings } from "./settings";
import { isSpeaking } from "./speech";

const IDLE_MS = 10 * 60_000;
let pages = 0;
let on = false;
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function set(next: boolean) {
  if (next !== on) keepAwake((on = next));
}

function used() {
  if (!pages || (on && Date.now() - last < 5000)) return;
  last = Date.now();
  set(true);
  clearTimeout(timer);
  timer = setTimeout(() => (isSpeaking() ? used() : set(false)), IDLE_MS);
}

if (typeof window !== "undefined") {
  for (const e of ["pointerdown", "scroll", "keydown"])
    window.addEventListener(e, used, { passive: true });
  document.addEventListener("visibilitychange", () => {
    // A browser lets the screen sleep again whenever the page is hidden.
    if (document.visibilityState !== "visible") return;
    on = false;
    used();
  });
}

/** Keeps the screen on while this page is open and `active`. */
export function useStayAwake(active = true) {
  const { settings } = useSettings();
  const want = active && settings.stayAwake;
  useEffect(() => {
    if (!want) return;
    pages++;
    last = 0;
    used();
    return () => {
      if (--pages) return;
      clearTimeout(timer);
      set(false);
    };
  }, [want]);
}
