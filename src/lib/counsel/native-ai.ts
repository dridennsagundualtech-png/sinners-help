/**
 * The optional larger AI for Ask Scripture, turned on only in Settings: Qwen2.5 1.5B Instruct,
 * run natively by llama.cpp in the Android app (LocalAiPlugin.java, android/app/src/main/cpp),
 * offered on phones with about 6 GB of memory or more. It writes the same guided reflection as
 * the small model in llm.ts, with the same prompt and checks, but understands the verses far
 * better. The small model stays the default; questions that match a situation use the checked
 * notes and no AI at all.
 *
 * The model file (about 1 GB) is downloaded once into the app's private files and checked against
 * its SHA-256; after that nothing goes online. Stored: localStorage "sc.nativeAi" (NativeAiPrefs).
 */
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { t } from "@/lib/lang";
import { isNative } from "@/lib/native";
import { readLocal, writeLocal } from "@/lib/storage";
import {
  CLAUSE_TOKENS,
  REFLECTION_PASSAGES,
  SAMPLING,
  VERSE_WORDS,
  checkReflection,
  guidedReflection,
  reflectionChat,
  type ChatTurn,
  type CheckedReflection,
  type ContextPassage,
  type ModelWriter,
} from "./llm";

export const NATIVE_MODEL = {
  file: "qwen2.5-1.5b-instruct-q4_0.gguf",
  name: "Qwen2.5 1.5B Instruct",
  license: "Apache-2.0, Qwen team (Alibaba Cloud)",
  approxMB: 900,
  /** Phones report a little less than their size: a 6 GB phone shows about 5.5 GB. */
  minRamMB: 5200,
  /**
   * Tried in order (the smaller file first); each is checked against its own SHA-256, measured
   * by sinners-cure-native-ai.yml. Q4_0 because llama.cpp
   * rearranges it at load for the fast int8 instructions of recent phone processors.
   */
  sources: [
    {
      url: "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_0.gguf",
      bytes: 937535744,
      sha256: "a5ab77ebbd1d6d70250ff415339935bebac619b7acc508f71545f08231369dc1",
    },
    {
      url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_0.gguf",
      bytes: 1066227232,
      sha256: "dcd819ff094852c38faba6873d8ff0c9d51eadb2844539e52042ae5d647bbfdb",
    },
  ],
};

const PREFS_KEY = "sc.nativeAi";
const N_CTX = 2048;

export interface NativeAiPrefs {
  /** Use the larger AI for Ask Scripture reflections (only once it is downloaded). */
  enabled: boolean;
}

interface Info {
  native: boolean;
  ramMB: number;
  cores: number;
  bytes: number;
  partBytes: number;
  loaded: boolean;
  freeMB: number;
}

interface LocalAi {
  info(o: { file: string }): Promise<Info>;
  download(o: { file: string; urls: string[]; sha256: string }): Promise<{ bytes: number }>;
  cancelDownload(): Promise<void>;
  remove(o: { file: string }): Promise<void>;
  load(o: { file: string; nCtx: number }): Promise<{ nCtx: number }>;
  unload(): Promise<void>;
  countTokens(o: { text: string }): Promise<{ n: number }>;
  begin(o: { temp: number; topP: number; topK: number; penaltyRepeat: number }): Promise<void>;
  read(o: { text: string }): Promise<void>;
  write(o: { max: number }): Promise<{ text: string; stopped: boolean }>;
  stop(): Promise<void>;
  addListener(
    event: "download",
    cb: (d: { phase: "download" | "checking"; received: number; total: number }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(event: "text", cb: (d: { text: string }) => void): Promise<PluginListenerHandle>;
}

const LocalAi = registerPlugin<LocalAi>("LocalAi");

export type NativeAiStatus =
  | { kind: "checking" }
  /** Not offered: a browser, an APK without the engine, or too little memory. */
  | { kind: "unavailable"; why: "browser" | "engine" | "memory"; ramMB: number }
  | { kind: "none"; ramMB: number; partBytes: number }
  | { kind: "downloading"; loaded: number; total: number; checking: boolean }
  | { kind: "ready"; bytes: number }
  | { kind: "error"; message: string };

let status: NativeAiStatus = isNative()
  ? { kind: "checking" }
  : { kind: "unavailable", why: "browser", ramMB: 0 };
let prefs = readLocal<NativeAiPrefs>(PREFS_KEY, { enabled: false });
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (s: NativeAiStatus) => {
  status = s;
  emit();
};
let checked: Promise<void> | null = null;

/** Asks the phone what it can do and whether the model is here. */
export function refreshNativeAi(): Promise<void> {
  if (!isNative()) return Promise.resolve();
  checked = LocalAi.info({ file: NATIVE_MODEL.file })
    .then((i) => {
      if (status.kind === "downloading") return;
      if (i.bytes > 0) set({ kind: "ready", bytes: i.bytes });
      else if (!i.native) set({ kind: "unavailable", why: "engine", ramMB: i.ramMB });
      else if (i.ramMB < NATIVE_MODEL.minRamMB)
        set({ kind: "unavailable", why: "memory", ramMB: i.ramMB });
      else set({ kind: "none", ramMB: i.ramMB, partBytes: i.partBytes });
    })
    .catch(() => set({ kind: "unavailable", why: "engine", ramMB: 0 }));
  return checked;
}

export function useNativeAi(): { status: NativeAiStatus; prefs: NativeAiPrefs } {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      if (!checked) void refreshNativeAi();
      return () => listeners.delete(cb);
    },
    () => status,
    () => status,
  );
  const p = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => prefs,
    () => prefs,
  );
  return { status: s, prefs: p };
}

export function setNativeAiEnabled(enabled: boolean) {
  prefs = { ...prefs, enabled };
  writeLocal(PREFS_KEY, prefs);
  emit();
  if (!enabled) void LocalAi.unload().catch(() => undefined);
}

/** Whether Ask Scripture should write with the larger AI. */
export const nativeAiActive = () => prefs.enabled && status.kind === "ready";

export async function downloadNativeAi(): Promise<void> {
  const sources = NATIVE_MODEL.sources.filter((s) => s.sha256);
  const total = NATIVE_MODEL.approxMB * 1024 * 1024;
  set({ kind: "downloading", loaded: 0, total, checking: false });
  const sub = await LocalAi.addListener("download", (d) =>
    set({
      kind: "downloading",
      loaded: d.received,
      total: d.total || total,
      checking: d.phase === "checking",
    }),
  );
  try {
    let last: unknown = null;
    // The plugin checks one SHA-256 per call, so each source is its own call (it resumes).
    for (const s of sources) {
      try {
        const r = await LocalAi.download({
          file: NATIVE_MODEL.file,
          urls: [s.url],
          sha256: s.sha256,
        });
        set({ kind: "ready", bytes: r.bytes });
        setNativeAiEnabled(true);
        return;
      } catch (e) {
        last = e;
        if (e instanceof Error && e.message === "Cancelled") break;
      }
    }
    const msg = last instanceof Error ? last.message : String(last);
    if (msg === "Cancelled") await refreshNativeAi();
    else
      set({
        kind: "error",
        message: t(
          `The download did not finish (${msg}). Check your internet connection and try again; it continues where it stopped.`,
          `Hindi natapos ang download (${msg}). Tingnan ang iyong internet at subukang muli; itutuloy ito kung saan huminto.`,
        ),
      });
  } finally {
    void sub.remove();
  }
}

export const cancelNativeAiDownload = () => LocalAi.cancelDownload();

export async function removeNativeAi(): Promise<void> {
  setNativeAiEnabled(false);
  await LocalAi.remove({ file: NATIVE_MODEL.file });
  await refreshNativeAi();
}

/** Qwen2.5's chat template (ChatML), as the model was trained with it. */
export const chatml = (turns: ChatTurn[]) =>
  turns.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join("") +
  "<|im_start|>assistant\n";

const stopped = () => new DOMException("Stopped", "AbortError");

function nativeWriter(signal: AbortSignal): ModelWriter {
  const check = () => {
    if (signal.aborted) throw stopped();
  };
  return {
    async read(text) {
      check();
      try {
        await LocalAi.read({ text });
      } catch (e) {
        if (signal.aborted) throw stopped();
        throw e;
      }
    },
    // The engine stops at the end of the sentence by the same rule as endsSentence.
    async write(max, _done, onText) {
      check();
      const sub = await LocalAi.addListener("text", (d) => onText(d.text));
      try {
        const r = await LocalAi.write({ max });
        if (r.stopped || signal.aborted) throw stopped();
        return r.text;
      } finally {
        void sub.remove();
      }
    },
  };
}

/** Writes a reflection with the larger AI, calling `onText` as it grows. */
export async function writeNativeReflection(
  question: string,
  passages: ContextPassage[],
  practices: string[],
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<CheckedReflection> {
  const stop = signal ?? new AbortController().signal;
  const onAbort = () => void LocalAi.stop();
  stop.addEventListener("abort", onAbort);
  try {
    const { nCtx } = await LocalAi.load({ file: NATIVE_MODEL.file, nCtx: N_CTX });
    const room = nCtx - (REFLECTION_PASSAGES + 1) * (CLAUSE_TOKENS + 12) - 16;
    let use = passages.slice(0, REFLECTION_PASSAGES);
    let maxWords = VERSE_WORDS;
    let prompt = chatml(reflectionChat(question, use, practices, maxWords));
    while ((await LocalAi.countTokens({ text: prompt })).n > room) {
      if (maxWords > 25) maxWords = Math.floor(maxWords * 0.7);
      else if (use.length > 1) use = use.slice(0, -1);
      else break;
      prompt = chatml(reflectionChat(question, use, practices, maxWords));
    }
    await LocalAi.begin({
      temp: SAMPLING.temp,
      topP: SAMPLING.top_p,
      topK: SAMPLING.top_k,
      penaltyRepeat: SAMPLING.penalty_repeat,
    });
    const raw = await guidedReflection(nativeWriter(stop), prompt, use, (text) =>
      onText(checkReflection(text, use).text),
    );
    return checkReflection(raw, use);
  } finally {
    stop.removeEventListener("abort", onAbort);
  }
}
