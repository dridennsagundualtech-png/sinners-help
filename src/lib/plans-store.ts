import { bookById } from "@/data/books";
import { PLANS, type PlanReading, type ReadingPlan } from "@/data/plans";
import { t } from "./lang";
import { readLocal, useLocal, writeLocal } from "./storage";
import { markPath, practicesOn, togglePath } from "./streak";
import { undoToast } from "./toast";

/** planId -> list of completed day indexes. A plan with an empty list has been begun. */
export type PlanProgress = Record<string, number[]>;
const KEY = "sc.plans";
export const usePlanProgress = () => useLocal<PlanProgress>(KEY, {});

export interface PlanDay {
  plan: ReadingPlan;
  /** The first day not done yet, from 0. */
  day: number;
  readings: PlanReading[];
}
/** The day to read next, or null when the plan is finished. */
export function nextDay(plan: ReadingPlan, progress: PlanProgress): PlanDay | null {
  const done = new Set(progress[plan.id] ?? []);
  const day = plan.days.findIndex((_, i) => !done.has(i));
  return day < 0 ? null : { plan, day, readings: plan.days[day]! };
}
/** The next day of every plan that has been begun. */
export const daysToRead = (progress: PlanProgress): PlanDay[] =>
  PLANS.flatMap((p) => (progress[p.id] ? (nextDay(p, progress) ?? []) : []));

export function beginPlan(id: string) {
  const all = readLocal<PlanProgress>(KEY, {});
  if (!all[id]) writeLocal(KEY, { ...all, [id]: [] });
}

function setDay(id: string, day: number, done: boolean) {
  const all = readLocal<PlanProgress>(KEY, {});
  const days = new Set(all[id] ?? []);
  if (done) days.add(day);
  else days.delete(day);
  writeLocal(KEY, { ...all, [id]: [...days].sort((a, b) => a - b) });
}
export const toggleDay = (id: string, day: number) =>
  setDay(id, day, !(readLocal<PlanProgress>(KEY, {})[id] ?? []).includes(day));

/** Marks a day read, which is also the day's spiritual reading. Undo takes back both. */
export function finishDay({ plan, day }: PlanDay) {
  const now = new Date();
  const already = practicesOn(now).includes("reading");
  setDay(plan.id, day, true);
  markPath("reading", now);
  undoToast(t(`Day ${day + 1} done`, `Tapos na ang araw ${day + 1}`), () => {
    setDay(plan.id, day, false);
    if (!already && practicesOn(now).includes("reading")) togglePath("reading", now);
  });
}

export function restartPlan(id: string) {
  const days = readLocal<PlanProgress>(KEY, {})[id] ?? [];
  const put = (v: number[]) => writeLocal(KEY, { ...readLocal<PlanProgress>(KEY, {}), [id]: v });
  put([]);
  undoToast(t("Plan started over", "Sinimulan muli ang plano"), () => put(days));
}

/** "Isaiah 1–3, Jonah 2" */
export function readingsLabel(rs: PlanReading[]): string {
  const parts: string[] = [];
  for (let i = 0; i < rs.length;) {
    const a = rs[i]!;
    let j = i;
    while (rs[j + 1]?.book === a.book && rs[j + 1]!.chapter === rs[j]!.chapter + 1) j++;
    const name = bookById(a.book)?.name ?? a.book;
    parts.push(j > i ? `${name} ${a.chapter}–${rs[j]!.chapter}` : `${name} ${a.chapter}`);
    i = j + 1;
  }
  return parts.join(", ");
}
