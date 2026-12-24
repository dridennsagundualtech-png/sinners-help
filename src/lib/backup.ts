/**
 * "Save a copy" and "Restore" (routes/more.backup.tsx): what a person made in the app, as one JSON
 * file that they keep where they like.
 *
 *   { app: "sinners-help", format: 1, savedAt: ISO date, data: { "sc.notes": …, … } }
 *
 * Never in it: the ticks of the Confession guide. Ask Scripture questions only when chosen.
 * Restoring adds to what is on the phone and deletes nothing. A file may be damaged or edited, so
 * only values of the right shape are taken from it.
 */
import { PLANS } from "@/data/plans";
import { PRACTICES } from "@/data/practices";
import { TRANSLATIONS } from "@/data/bible";
import { HL_COLORS } from "./bible-store";
import { DEFAULT_CALENDAR } from "./calendar";
import { DEFAULT_COUNSEL_PREFS, type CounselEntry } from "./counsel/history";
import type { Intention } from "./intentions";
import { DEFAULT_SETTINGS, TEXT_SCALES } from "./settings";
import { readLocal, removeLocal, writeLocal } from "./storage";

const APP = "sinners-help";
const FORMAT = 1;

type Data = Record<string, unknown>;
type Dict<T> = Record<string, T>;

export interface Backup {
  savedAt: string;
  data: Data;
}

const isDict = (v: unknown): v is Dict<unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const dict = <T>(v: unknown, keep: (k: string, x: unknown) => boolean) =>
  Object.fromEntries(Object.entries(isDict(v) ? v : {}).filter(([k, x]) => keep(k, x))) as Dict<T>;
const list = <T>(v: unknown, keep: (x: unknown) => boolean) =>
  (Array.isArray(v) ? v.filter(keep) : []) as T[];
const isVerse = (v: unknown) => isText(v) && /^[0-9A-Z]{3}\.\d{1,3}\.\d{1,3}$/.test(v);
const isDay = (v: unknown) => isText(v) && /^\d{4}-\d\d-\d\d$/.test(v);
const isPractice = (v: unknown) => PRACTICES.some((p) => p.id === v);
const union = <T>(a: T[], b: T[]) => [...new Set([...a, ...b])];

interface Part<T = never> {
  /** The usable part of what a file has. */
  clean: (v: unknown) => T;
  /** What is on the phone with the file's added. */
  merge: (mine: T, theirs: T) => T;
}
const part = <T>(p: Part<T>) => p as unknown as Part;

/** Both notes when they differ, so neither is lost. */
const bothNotes = (mine: string, theirs: string) =>
  mine.includes(theirs) ? mine : theirs.includes(mine) ? theirs : `${mine}\n\n${theirs}`;

/** What a person made, in the order the screen lists it. */
const MADE = {
  "sc.highlights": part<Dict<string>>({
    clean: (v) => dict(v, (k, x) => isVerse(k) && HL_COLORS.some((c) => c === x)),
    merge: (mine, theirs) => ({ ...theirs, ...mine }),
  }),
  "sc.notes": part<Dict<string>>({
    clean: (v) => dict(v, (k, x) => isVerse(k) && isText(x) && x.trim() !== ""),
    merge: (mine, theirs) => {
      const out = { ...theirs, ...mine };
      for (const k in theirs) if (mine[k]) out[k] = bothNotes(mine[k], theirs[k]!);
      return out;
    },
  }),
  "sc.bookmarks": part<string[]>({
    clean: (v) => union(list<string>(v, isVerse), []),
    merge: (mine, theirs) => [...theirs.filter((k) => !mine.includes(k)), ...mine],
  }),
  "sc.intentions": part<Intention[]>({
    clean: (v) =>
      list<Intention>(v, (x) => isDict(x) && isText(x["id"]) && isText(x["text"])).map((x) => ({
        id: x.id,
        text: x.text,
        created: isDay(x.created) ? x.created : "",
        ...(x.answered ? { answered: true } : {}),
      })),
    merge: (mine, theirs) =>
      [...mine, ...theirs.filter((x) => !mine.some((m) => m.id === x.id))].sort(
        (a, b) => Number(b.id) - Number(a.id),
      ),
  }),
  "sc.prayedDays": part<string[]>({
    clean: (v) => list(v, isDay),
    merge: (mine, theirs) => union(mine, theirs).sort(),
  }),
  "sc.path": part<Dict<string[]>>({
    clean: (v) =>
      Object.fromEntries(
        Object.entries(dict<unknown>(v, isDay)).map(([k, x]) => [k, list<string>(x, isPractice)]),
      ),
    merge: (mine, theirs) => mergeLists(mine, theirs),
  }),
  "sc.plans": part<Dict<number[]>>({
    clean: (v) =>
      Object.fromEntries(
        PLANS.flatMap((p) => {
          const days = list<number>(
            isDict(v) ? v[p.id] : null,
            (d) => Number.isInteger(d) && (d as number) >= 0 && (d as number) < p.days.length,
          );
          return days.length ? [[p.id, days]] : [];
        }),
      ),
    merge: (mine, theirs) => {
      const all = mergeLists(mine, theirs);
      for (const days of Object.values(all)) days.sort((a, b) => a - b);
      return all;
    },
  }),
  "sc.resolution": part<{ date: string; text: string } | null>({
    clean: (v) =>
      isDict(v) && isDay(v["date"]) && isText(v["text"])
        ? { date: v["date"] as string, text: v["text"] }
        : null,
    merge: (mine, theirs) => (!mine || (theirs && theirs.date > mine.date) ? theirs : mine),
  }),
  "sc.bible.last": part<{ book: string; ch: number; v?: number } | null>({
    clean: (v) =>
      isDict(v) && isText(v["book"]) && Number.isInteger(v["ch"])
        ? {
            book: v["book"],
            ch: v["ch"] as number,
            ...(Number.isInteger(v["v"]) ? { v: v["v"] as number } : {}),
          }
        : null,
    merge: (mine, theirs) => mine ?? theirs,
  }),
  "sc.counsel": part<CounselEntry[]>({
    clean: (v) =>
      list<CounselEntry>(
        v,
        (x) =>
          isDict(x) &&
          isText(x["id"]) &&
          isText(x["question"]) &&
          !Number.isNaN(Date.parse(String(x["at"]))) &&
          Array.isArray(x["passages"]) &&
          x["passages"].every(isText) &&
          Array.isArray(x["topicIds"]) &&
          x["topicIds"].every(isText),
      ).map(({ id, at, question, topicIds, passages, reflection, saved }) => ({
        id,
        at,
        question,
        topicIds,
        passages,
        ...(isText(reflection) ? { reflection } : {}),
        ...(saved ? { saved: true } : {}),
      })),
    merge: (mine, theirs) =>
      [...mine, ...theirs.filter((x) => !mine.some((m) => m.id === x.id))].sort((a, b) =>
        b.at.localeCompare(a.at),
      ),
  }),
};
type MadeKey = keyof typeof MADE;
const QUESTIONS = "sc.counsel";

function mergeLists<T>(mine: Dict<T[]>, theirs: Dict<T[]>): Dict<T[]> {
  const out: Dict<T[]> = {};
  for (const k of Object.keys({ ...theirs, ...mine }))
    out[k] = union(mine[k] ?? [], theirs[k] ?? []);
  return out;
}

/** Choices made in Settings, taken as they are when "settings too" is chosen. */
const CHOICES: Record<string, (v: unknown) => unknown> = {
  "sc.settings": cleanSettings,
  "sc.translation": (v) => (isText(v) && v in TRANSLATIONS ? v : undefined),
  "sc.counselPrefs": (v) => dict(v, (k, x) => k in DEFAULT_COUNSEL_PREFS && typeof x === "boolean"),
  "sc.ethiopicShown": (v) => (typeof v === "boolean" ? v : undefined),
};

/** Known settings with values this version understands; the rest is left out. */
function cleanSettings(v: unknown) {
  if (!isDict(v)) return undefined;
  const oneOf: Partial<Record<keyof typeof DEFAULT_SETTINGS, unknown[]>> = {
    lang: ["en", "tl"],
    voice: ["grace", "gabriel", "alan", "phone"],
    theme: ["light", "dark", "phone"],
    textScale: TEXT_SCALES,
    goal: ["any", "full"],
    voiceRate: [0.75, 0.9, 1.05],
    stayAwake: [true, false],
  };
  const out = dict<unknown>(v, (k, x) => !!oneOf[k as keyof typeof oneOf]?.includes(x));
  const isTime = (x: unknown) => isText(x) && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(x);
  if (isTime(v["reminder"])) out["reminder"] = v["reminder"];
  const alarms = dict(
    v["alarms"],
    (k, x) => ["angelus", "mercy", "rosary", "night"].includes(k) && isTime(x),
  );
  if (Object.keys(alarms).length) out["alarms"] = alarms;
  if (Array.isArray(v["plan"])) out["plan"] = v["plan"].filter(isPractice);
  const calendar = dict(v["calendar"], (k, x) => k in DEFAULT_CALENDAR && typeof x === "boolean");
  out["calendar"] = { ...DEFAULT_CALENDAR, ...calendar };
  return out;
}

const stored = (key: string) => readLocal<unknown>(key, null);

export function makeBackup(withQuestions: boolean, now = new Date()): string {
  const data: Data = {};
  for (const key of [...Object.keys(MADE), ...Object.keys(CHOICES)]) {
    if (key === QUESTIONS && !withQuestions) continue;
    const value = stored(key);
    if (value !== null) data[key] = value;
  }
  return JSON.stringify({ app: APP, format: FORMAT, savedAt: now.toISOString(), data }, null, 1);
}

/** The usable contents of a file, or why it can't be read. */
export function readBackup(text: string): Backup | "not-ours" | "newer" {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return "not-ours";
  }
  if (!isDict(file) || file["app"] !== APP || !isDict(file["data"])) return "not-ours";
  if (Number(file["format"]) > FORMAT) return "newer";
  const from = file["data"];
  const data: Data = {};
  for (const key of Object.keys(MADE) as MadeKey[])
    if (from[key] !== undefined) data[key] = MADE[key].clean(from[key]);
  for (const key in CHOICES) {
    const value = from[key] === undefined ? undefined : CHOICES[key]!(from[key]);
    if (value !== undefined) data[key] = value;
  }
  const savedAt = String(file["savedAt"]);
  return { savedAt: Number.isNaN(Date.parse(savedAt)) ? "" : savedAt, data };
}

export const hasChoices = (b: Backup) => Object.keys(CHOICES).some((k) => k in b.data);

export type Counts = Record<
  "highlights" | "notes" | "bookmarks" | "intentions" | "days" | "planDays" | "questions",
  number
>;
/** How much there is of each, in a file or (without one) on this phone. */
export function countOf(data?: Data): Counts {
  const get = (key: MadeKey): unknown =>
    MADE[key].clean((data ? data[key] : stored(key)) ?? undefined);
  const size = (key: MadeKey) => {
    const v = get(key);
    return Array.isArray(v) ? v.length : Object.keys(v ?? {}).length;
  };
  return {
    highlights: size("sc.highlights"),
    notes: size("sc.notes"),
    bookmarks: size("sc.bookmarks"),
    intentions: size("sc.intentions"),
    days: size("sc.prayedDays"),
    planDays: Object.values(get("sc.plans") as unknown as Dict<number[]>).flat().length,
    questions: size(QUESTIONS),
  };
}

/** Adds a copy to this phone. Returns a function that puts everything back as it was. */
export function restore(backup: Backup, withSettings: boolean): () => void {
  const before = new Map<string, unknown>();
  const put = (key: string, value: unknown) => {
    before.set(key, stored(key));
    writeLocal(key, value);
  };
  for (const key of Object.keys(MADE) as MadeKey[]) {
    const theirs = backup.data[key];
    if (theirs === undefined || theirs === null) continue;
    const { clean, merge } = MADE[key];
    put(key, merge(clean(stored(key) ?? undefined), theirs as never));
  }
  if (withSettings)
    for (const key in CHOICES) {
      const theirs = backup.data[key];
      if (theirs === undefined) continue;
      const mine = stored(key);
      put(key, isDict(theirs) && isDict(mine) ? { ...mine, ...theirs } : theirs);
    }
  return () => {
    for (const [key, value] of before) {
      if (value === null) removeLocal(key);
      else writeLocal(key, value);
    }
  };
}

/** Nothing of the person's own on this phone yet: a copy's settings are probably wanted too. */
export const isEmptyPhone = () => Object.values(countOf()).every((n) => n === 0);
