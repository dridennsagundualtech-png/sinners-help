/**
 * Ask Scripture conversations, kept only on this phone (localStorage).
 *   sc.counsel       CounselEntry[], newest first, at most 50 (saved ones are never dropped)
 *   sc.counselPrefs  { keep, autoReflect, prepared }
 */
import { useLocal, readLocal, writeLocal } from "@/lib/storage";

export interface CounselEntry {
  id: string;
  /** ISO date and time */
  at: string;
  question: string;
  topicIds: string[];
  /** Passage keys, e.g. "MAT.6.25-27" */
  passages: string[];
  /** Reflection written by the on-phone AI, if any. */
  reflection?: string;
  saved?: boolean;
}

export interface CounselPrefs {
  /** Keep questions in the history at all. */
  keep: boolean;
  /** Write an AI reflection automatically when the model is downloaded. */
  autoReflect: boolean;
  /**
   * Answer questions that match a prepared situation with its checked notes. Off: the AI writes
   * for every question (the notes are still used while no AI is downloaded).
   */
  prepared: boolean;
}

export const COUNSEL_KEY = "sc.counsel";
export const COUNSEL_PREFS_KEY = "sc.counselPrefs";
export const DEFAULT_COUNSEL_PREFS: CounselPrefs = {
  keep: true,
  autoReflect: true,
  prepared: true,
};
const MAX = 50;

export const useCounselHistory = () => useLocal<CounselEntry[]>(COUNSEL_KEY, []);
export function useCounselPrefs() {
  const [p, set] = useLocal<Partial<CounselPrefs>>(COUNSEL_PREFS_KEY, DEFAULT_COUNSEL_PREFS);
  const prefs: CounselPrefs = { ...DEFAULT_COUNSEL_PREFS, ...p };
  return [
    prefs,
    (patch: Partial<CounselPrefs>) => set((x) => ({ ...DEFAULT_COUNSEL_PREFS, ...x, ...patch })),
  ] as const;
}

/** Adds or replaces an entry (by id). Does nothing if the person turned history off, unless saved. */
export function putCounsel(entry: CounselEntry) {
  const prefs = {
    ...DEFAULT_COUNSEL_PREFS,
    ...readLocal<Partial<CounselPrefs>>(COUNSEL_PREFS_KEY, {}),
  };
  const list = readLocal<CounselEntry[]>(COUNSEL_KEY, []);
  const rest = list.filter((e) => e.id !== entry.id);
  if (!prefs.keep && !entry.saved) {
    if (rest.length !== list.length) writeLocal(COUNSEL_KEY, rest);
    return;
  }
  const next = [entry, ...rest];
  const saved = next.filter((e) => e.saved);
  const recent = next.filter((e) => !e.saved).slice(0, Math.max(0, MAX - saved.length));
  writeLocal(
    COUNSEL_KEY,
    next.filter((e) => e.saved || recent.includes(e)),
  );
}

export function deleteCounsel(id: string) {
  writeLocal(
    COUNSEL_KEY,
    readLocal<CounselEntry[]>(COUNSEL_KEY, []).filter((e) => e.id !== id),
  );
}

export function clearCounsel(keepSaved: boolean) {
  writeLocal(
    COUNSEL_KEY,
    keepSaved ? readLocal<CounselEntry[]>(COUNSEL_KEY, []).filter((e) => e.saved) : [],
  );
}
