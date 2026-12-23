/**
 * How long a Rosary or chaplet that was left part way is kept. It is yours until the end of the
 * day, and one still being prayed at midnight carries on; left for hours on another day, it
 * starts fresh. A finished one is over as soon as the day is.
 */
const STILL_PRAYING_MS = 3 * 60 * 60 * 1000;

export interface Begun {
  /** The day it was begun, "" when it has not been. */
  day: string;
  /** When the last step was taken (milliseconds). */
  at?: number;
}

export function isOver(p: Begun, today: string, finished: boolean, now = Date.now()): boolean {
  if (p.day === "" || p.day === today) return false;
  return finished || now - (p.at ?? 0) > STILL_PRAYING_MS;
}
