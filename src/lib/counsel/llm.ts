/**
 * Optional written reflection by a small language model that runs on the phone (llama.cpp in
 * WebAssembly, via wllama). The model (SmolLM2-360M-Instruct, about 270 MB) is downloaded once
 * from Hugging Face into Cache Storage ("sc-ai-models"); after that nothing goes online.
 * The model only sees the question and the retrieved verses, and the app checks every reference
 * it writes against those verses. Without the model, Ask Scripture still works (retrieval only).
 *
 * Stored: Cache Storage "sc-ai-models" (the .gguf file) and localStorage "sc.ai" (AiState).
 */
import { useSyncExternalStore } from "react";
import { readLocal, writeLocal } from "@/lib/storage";
import { bookById, BOOKS } from "@/data/books";
import { t } from "@/lib/lang";

export const AI_MODEL = {
  id: "smollm2-360m-instruct-q4km",
  name: "SmolLM2 360M Instruct",
  license: "Apache-2.0, Hugging Face",
  approxMB: 270,
  /** Tried in order until one answers. */
  urls: [
    "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
    "https://huggingface.co/QuantFactory/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct.Q4_K_M.gguf",
    "https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/resolve/main/smollm2-360m-instruct-q8_0.gguf",
  ],
};

const CACHE = "sc-ai-models";
const CACHE_KEY = `https://sinnerscure.app/models/${AI_MODEL.id}.gguf`;
const STATE_KEY = "sc.ai";

export interface AiState {
  model: string;
  bytes: number;
  downloadedAt: string;
  source: string;
}

export type AiStatus =
  | { kind: "none" }
  | { kind: "downloading"; loaded: number; total: number }
  | { kind: "ready"; bytes: number }
  | { kind: "loading" }
  | { kind: "error"; message: string };

let status: AiStatus = readLocal<AiState | null>(STATE_KEY, null)
  ? { kind: "ready", bytes: 0 }
  : { kind: "none" };
const listeners = new Set<() => void>();
const set = (s: AiStatus) => {
  status = s;
  listeners.forEach((l) => l());
};

export function useAiStatus(): AiStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
    () => status,
  );
}

export const aiSupported = () =>
  typeof caches !== "undefined" && typeof WebAssembly !== "undefined";

let controller: AbortController | null = null;

/** Downloads the model into Cache Storage, streaming so the phone never holds it twice in memory. */
export async function downloadModel(): Promise<void> {
  if (!aiSupported()) {
    set({
      kind: "error",
      message: t(
        "This phone cannot store the AI model.",
        "Hindi kayang itago ng teleponong ito ang AI.",
      ),
    });
    return;
  }
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  try {
    void navigator.storage?.persist?.();
    let res: Response | null = null;
    let source = "";
    for (const url of AI_MODEL.urls) {
      try {
        const r = await fetch(url, { signal });
        if (r.ok && r.body) {
          res = r;
          source = url;
          break;
        }
      } catch (e) {
        if (signal.aborted) throw e;
      }
    }
    if (!res?.body)
      throw new Error(
        t(
          "Could not reach the download. Check your internet connection.",
          "Hindi maabot ang download. Tingnan ang iyong internet.",
        ),
      );
    const expected = Number(res.headers.get("content-length")) || 0;
    const total = expected || AI_MODEL.approxMB * 1024 * 1024;
    let loaded = 0;
    let lastPaint = 0;
    set({ kind: "downloading", loaded, total });
    const counter = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        loaded += chunk.byteLength;
        const now = Date.now();
        if (now - lastPaint > 250) {
          lastPaint = now;
          set({ kind: "downloading", loaded, total });
        }
        ctl.enqueue(chunk);
      },
    });
    const cache = await caches.open(CACHE);
    try {
      await cache.put(
        CACHE_KEY,
        new Response(res.body.pipeThrough(counter), {
          headers: { "content-type": "application/octet-stream" },
        }),
      );
    } catch (e) {
      if (signal.aborted) throw e;
      if (expected && loaded < expected)
        throw new Error(
          t(
            "The download stopped before the end. Check your internet connection and try again.",
            "Huminto ang pag-download bago matapos. Tingnan ang internet at subukang muli.",
          ),
        );
      throw new Error(
        t(
          "There is not enough free space on this phone to keep the AI. It needs about 300 MB.",
          "Kulang ang bakanteng espasyo sa teleponong ito para sa AI. Kailangan nito ng mga 300 MB.",
        ),
      );
    }
    const stored = await cache.match(CACHE_KEY);
    const blob = await stored?.blob();
    const head = blob ? new Uint8Array(await blob.slice(0, 4).arrayBuffer()) : null;
    const complete = expected ? blob?.size === expected : (blob?.size ?? 0) > 100 * 1024;
    if (!blob || !head || String.fromCharCode(...head) !== "GGUF" || !complete) {
      await cache.delete(CACHE_KEY);
      throw new Error(
        t(
          "The download was incomplete. Please try again.",
          "Hindi kumpleto ang download. Pakisubukang muli.",
        ),
      );
    }
    writeLocal<AiState>(STATE_KEY, {
      model: AI_MODEL.id,
      bytes: blob.size,
      downloadedAt: new Date().toISOString(),
      source,
    });
    set({ kind: "ready", bytes: blob.size });
  } catch (e) {
    if (signal.aborted) set({ kind: "none" });
    else set({ kind: "error", message: e instanceof Error ? e.message : String(e) });
  } finally {
    controller = null;
  }
}

export function cancelDownload() {
  controller?.abort();
}

export async function deleteModel() {
  await unloadModel();
  try {
    await (await caches.open(CACHE)).delete(CACHE_KEY);
  } catch {
    /* nothing stored */
  }
  writeLocal(STATE_KEY, null);
  set({ kind: "none" });
}

/** Checks the stored model is really there (e.g. after the phone cleared app storage). */
export async function checkModel(): Promise<void> {
  if (!aiSupported() || status.kind === "downloading") return;
  const state = readLocal<AiState | null>(STATE_KEY, null);
  if (!state) return set({ kind: "none" });
  const hit = await (await caches.open(CACHE)).match(CACHE_KEY);
  if (!hit) {
    writeLocal(STATE_KEY, null);
    return set({ kind: "none" });
  }
  if (status.kind !== "loading") set({ kind: "ready", bytes: state.bytes });
}

type Wllama = import("@wllama/wllama").Wllama;
let engine: Promise<Wllama> | null = null;

async function loadEngine(): Promise<Wllama> {
  const [{ Wllama }, single, multi] = await Promise.all([
    import("@wllama/wllama"),
    import("@wllama/wllama/esm/single-thread/wllama.wasm?url"),
    import("@wllama/wllama/esm/multi-thread/wllama.wasm?url"),
  ]);
  const w = new Wllama(
    {
      "single-thread/wllama.wasm": (single as { default: string }).default,
      "multi-thread/wllama.wasm": (multi as { default: string }).default,
    },
    { suppressNativeLog: true },
  );
  const hit = await (await caches.open(CACHE)).match(CACHE_KEY);
  if (!hit) throw new Error(t("The AI is not downloaded.", "Hindi pa naka-download ang AI."));
  const blob = await hit.blob();
  const threads = globalThis.crossOriginIsolated
    ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))
    : 1;
  await w.loadModel([blob], { n_ctx: 2048, n_threads: threads });
  return w;
}

export async function unloadModel() {
  const e = engine;
  engine = null;
  if (e) await (await e.catch(() => null))?.exit();
}

const N_PREDICT = 260;

export const SYSTEM_PROMPT = [
  "You are a faithful Catholic spiritual companion inside the Sinner's Cure app.",
  "You answer only from the Bible verses provided to you in the current context.",
  "Never invent verses. Never add teachings that are not grounded in the given verses or the ordinary teaching of the Church.",
  "Tone: gentle, clear, hopeful, never harsh or scrupulous.",
  "Always end by listing the exact verse references you used so they can be tapped.",
  "When appropriate, gently point the user toward Confession, the Rosary, or trust in Divine Mercy.",
  "Write in English, in 3 to 5 short sentences, speaking to the person as 'you'.",
].join("\n");

export interface ContextPassage {
  /** e.g. "Matthew 6:25-27" */
  ref: string;
  key: string;
  text: string;
}

export function buildPrompt(
  question: string,
  passages: ContextPassage[],
  practices: string[],
  maxWords = 70,
): string {
  const verses = passages
    .map((p, i) => {
      const words = p.text.split(/\s+/);
      const text = words.length > maxWords ? `${words.slice(0, maxWords).join(" ")}…` : p.text;
      return `[${i + 1}] ${p.ref}: "${text}"`;
    })
    .join("\n");
  return [
    "Bible verses:",
    verses,
    practices.length ? `\nPractices the app can open: ${practices.join("; ")}.` : "",
    `\nMy situation: ${question.trim()}`,
    "\nWrite a short reflection for me based only on these verses. End with a line that starts with 'Verses:' and lists the references you used.",
  ].join("\n");
}

const BOOK_NAMES = [
  ...BOOKS.map((b) => b.name),
  "Psalm",
  "Song of Solomon",
  "Revelations",
  "Apocalypse",
].sort((a, b) => b.length - a.length);
const REF = new RegExp(
  `\\b(${BOOK_NAMES.map((n) => n.replace(/ /g, "\\s+")).join("|")})\\s+(\\d+):(\\d+)(?:\\s*[-–]\\s*(\\d+))?`,
  "gi",
);

/** Book and chapter:verse references written in a text, e.g. "Matthew 6:34". */
export function referencesIn(text: string): { book: string; ch: number; v: number }[] {
  const out: { book: string; ch: number; v: number }[] = [];
  for (const m of text.matchAll(REF)) {
    const name = (m[1] ?? "").replace(/\s+/g, " ").toLowerCase();
    const book = BOOKS.find(
      (b) =>
        b.name.toLowerCase() === name ||
        (name === "psalm" && b.id === "PSA") ||
        (name === "song of solomon" && b.id === "SNG") ||
        (name.startsWith("revelation") && b.id === "REV") ||
        (name === "apocalypse" && b.id === "REV"),
    );
    if (book) out.push({ book: book.id, ch: Number(m[2]), v: Number(m[3]) });
  }
  return out;
}

export interface CheckedReflection {
  text: string;
  /** Keys of the given passages the reflection referred to. */
  used: string[];
  /** Sentences removed because they cited verses that were not given. */
  removed: number;
}

/**
 * Keeps the reflection inside the given verses: drops the model's own "Verses:" list (the app shows
 * the real one), removes any sentence that cites a verse it was not given, and notes which given
 * passages it used.
 */
export function checkReflection(raw: string, passages: { key: string }[]): CheckedReflection {
  const inside = (r: { book: string; ch: number; v: number }) =>
    passages.find((p) => {
      const [b, c, vs = ""] = p.key.split(".");
      const [a = "0", z] = vs.split("-");
      return b === r.book && Number(c) === r.ch && r.v >= Number(a) && r.v <= Number(z ?? a);
    });
  const body = raw
    .replace(/<\|[^|]*\|>/g, "")
    .split(/\n\s*(?:verses?|references?|sources?)\s*(?:used)?\s*:/i)[0]!
    .trim();
  const used = new Set<string>();
  let removed = 0;
  const sentences = body.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [];
  const kept = sentences.filter((s) => {
    const refs = referencesIn(s);
    if (refs.some((r) => !inside(r))) {
      removed++;
      return false;
    }
    for (const r of refs) used.add(inside(r)!.key);
    return true;
  });
  for (const r of referencesIn(raw)) {
    const p = inside(r);
    if (p) used.add(p.key);
  }
  return { text: kept.join("").replace(/\s+/g, " ").trim(), used: [...used], removed };
}

/** Writes a reflection, calling `onText` as it grows. Returns the checked result. */
export async function writeReflection(
  question: string,
  passages: ContextPassage[],
  practices: string[],
  onText: (text: string) => void,
  signal?: AbortSignal,
): Promise<CheckedReflection> {
  if (!engine) {
    set({ kind: "loading" });
    engine = loadEngine();
  }
  let w: Wllama;
  try {
    w = await engine;
  } catch (e) {
    engine = null;
    set({ kind: "error", message: e instanceof Error ? e.message : String(e) });
    throw e;
  }
  const state = readLocal<AiState | null>(STATE_KEY, null);
  set({ kind: "ready", bytes: state?.bytes ?? 0 });
  // Fit the prompt in the context window: shorten the verses, then use fewer passages.
  const room = w.getLoadedContextInfo().n_ctx - N_PREDICT - 64;
  let use = passages;
  let words = 70;
  let prompt = buildPrompt(question, use, practices, words);
  while ((await w.tokenize(SYSTEM_PROMPT + prompt)).length > room) {
    if (words > 25) words = Math.floor(words * 0.6);
    else if (use.length > 1) use = use.slice(0, -1);
    else break;
    prompt = buildPrompt(question, use, practices, words);
  }
  const raw = await w.createChatCompletion(
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ],
    {
      nPredict: N_PREDICT,
      sampling: { temp: 0.35, top_p: 0.9, top_k: 40, penalty_repeat: 1.15 },
      onNewToken: (_t, _p, text) => onText(checkReflection(text, use).text || text),
      ...(signal ? { abortSignal: signal } : {}),
    },
  );
  return checkReflection(raw, use);
}

/** The name a verse key is shown with, e.g. "Psalm 23:1-3". */
export function refOfKey(key: string): string {
  const [b = "", c, vs] = key.split(".");
  const name = b === "PSA" ? "Psalm" : (bookById(b)?.name ?? b);
  return `${name} ${c}:${vs}`;
}
