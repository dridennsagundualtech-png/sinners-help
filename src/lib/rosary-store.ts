/** The Rosary being prayed (sc.rosary). */
import { mysteriesForDate, type MysterySetId } from "@/data/rosary";
import { dateKey } from "./liturgy";
import { rosarySteps } from "./steps";
import { readLocal, writeLocal } from "./storage";
import { isOver } from "./unfinished";

export interface RosaryProgress {
  set: MysterySetId | null;
  index: number;
  /** The day it was begun (or the mysteries were chosen). */
  day: string;
  /** When the last step was taken. */
  at?: number;
  started: boolean;
  litany: boolean;
  stMichael: boolean;
}

export const ROSARY_KEY = "sc.rosary";
export const NO_ROSARY: RosaryProgress = {
  set: null,
  index: 0,
  day: "",
  started: false,
  litany: false,
  stMichael: true,
};

export const rosaryLength = (p: RosaryProgress, today: Date) =>
  rosarySteps(p.set ?? mysteriesForDate(today), { litany: p.litany, stMichael: p.stMichael })
    .length;

/**
 * Chooses the mysteries for the next Rosary. A Rosary being prayed is left as it is: then this
 * returns the mysteries it has.
 */
export function chooseMysteries(set: MysterySetId, today = new Date()): MysterySetId | null {
  const p = { ...NO_ROSARY, ...readLocal<Partial<RosaryProgress>>(ROSARY_KEY, {}) };
  const day = dateKey(today);
  const length = rosaryLength(p, today);
  const praying = p.index > 0 && p.index < length && !isOver(p, day, false);
  if (praying) return p.set ?? mysteriesForDate(today);
  writeLocal(ROSARY_KEY, { ...p, set, index: 0, started: false, day, at: Date.now() });
  return null;
}
