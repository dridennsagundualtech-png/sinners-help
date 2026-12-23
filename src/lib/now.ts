/**
 * The current day, kept right while the app stays open. Android keeps an app in memory for days,
 * so "today" can't be read once when a screen opens: this store turns to the new day at midnight
 * and whenever the app comes back to the screen (or the phone's clock changes), and every screen
 * that shows the day follows. In a component use useToday(); elsewhere new Date() is fine.
 */
import { useSyncExternalStore } from "react";
import { dateKey } from "./liturgy";

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

let today = startOf(new Date());
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function wakeAtMidnight() {
  clearTimeout(timer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  timer = setTimeout(checkDay, next.getTime() - now.getTime() + 250);
}

/** Turns to the new day if the date has changed since the last look. */
export function checkDay() {
  const now = startOf(new Date());
  if (now.getTime() !== today.getTime()) {
    today = now;
    listeners.forEach((l) => l());
  }
  wakeAtMidnight();
}

if (typeof window !== "undefined") {
  wakeAtMidnight();
  const look = () => document.visibilityState !== "hidden" && checkDay();
  document.addEventListener("visibilitychange", look);
  window.addEventListener("focus", look);
  window.addEventListener("pageshow", look);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Midnight at the start of today; the same object until the day changes. */
export const useToday = (): Date =>
  useSyncExternalStore(
    subscribe,
    () => today,
    () => today,
  );

/** Today as "YYYY-MM-DD". */
export const useTodayKey = (): string => dateKey(useToday());

/** "2026-12-25" as a date. */
export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1);
}

/** The day `n` days after `d`. */
export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
