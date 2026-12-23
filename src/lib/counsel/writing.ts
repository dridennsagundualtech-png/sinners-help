/**
 * Reflections while the app is open. Writing goes on when the page is left, so you can open one of
 * the verses and come back to the finished reflection; and one that is not kept in the history
 * ("Keep my questions" off) is remembered here until the app closes.
 */
import { useSyncExternalStore } from "react";
import { COUNSEL_TOPICS } from "@/data/counsel-topics";
import { readLocal } from "@/lib/storage";
import { t } from "@/lib/lang";
import { COUNSEL_KEY, putCounsel, type CounselEntry } from "./history";
import { reflectionContext, writeReflection } from "./llm";
import { writeNativeReflection } from "./native-ai";
import { versePractices } from "./practices";

export interface Writing {
  text: string;
  /** Still being written. */
  busy: boolean;
  /** Why there is no reflection. */
  note?: string;
}

const byEntry = new Map<string, Writing>();
const listeners = new Set<() => void>();
let running: AbortController | null = null;
/** One at a time: the AI finishes stopping before the next reflection begins. */
let queue: Promise<void> = Promise.resolve();

function put(id: string, w: Writing) {
  byEntry.set(id, w);
  listeners.forEach((l) => l());
}

export function useWriting(id: string): Writing | undefined {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => byEntry.get(id),
  );
}

export const stopWriting = () => running?.abort();

async function write(entry: CounselEntry, big: boolean, signal: AbortSignal) {
  const { id } = entry;
  try {
    const context = await reflectionContext(entry.passages);
    const topics = entry.topicIds
      .map((tid) => COUNSEL_TOPICS.find((x) => x.id === tid))
      .filter((x) => !!x);
    const out = await (big ? writeNativeReflection : writeReflection)(
      entry.question,
      context,
      versePractices(context, topics).map((a) => a.label),
      (text) => put(id, { text, busy: true }),
      signal,
    );
    if (out.text.split(/\s+/).length < 12)
      put(id, {
        text: "",
        busy: false,
        note: t(
          "The AI could not write a useful reflection this time. The verses below are your answer.",
          "Hindi nakasulat ang AI ng maayos na pagninilay ngayon. Ang mga talata sa ibaba ang iyong sagot.",
        ),
      });
    else {
      put(id, { text: out.text, busy: false });
      // Kept with its question, unless that was deleted meanwhile or is not being kept.
      const kept = readLocal<CounselEntry[]>(COUNSEL_KEY, []).find((e) => e.id === id);
      if (kept) putCounsel({ ...kept, reflection: out.text });
    }
  } catch (e) {
    const note = signal.aborted ? {} : { note: e instanceof Error ? e.message : String(e) };
    put(id, { text: "", busy: false, ...note });
  }
}

/** Starts writing a reflection for this question, with the larger AI when `big`. */
export function startWriting(entry: CounselEntry, big: boolean) {
  stopWriting();
  const ctrl = (running = new AbortController());
  put(entry.id, { text: "", busy: true });
  queue = queue.then(() => write(entry, big, ctrl.signal));
}
