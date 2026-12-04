/**
 * Optional written reflection by a small language model that runs on the phone (llama.cpp in
 * WebAssembly, via wllama). The model (SmolLM2-360M-Instruct, Q4_0, about 220 MB) is downloaded once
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
import { getSource } from "./source";
import { spanOf } from "./retrieve";

export const AI_MODEL = {
  id: "smollm2-360m-instruct-q4_0",
  name: "SmolLM2 360M Instruct",
  license: "Apache-2.0, Hugging Face",
  approxMB: 220,
  /**
   * Tried in order until one answers. Q4_0 because it is the fastest in WebAssembly: in Chrome on
   * one thread it read the prompt 1.6 times as fast as Q4_K_M and wrote 1.4 times as fast
   * (sinners-cure-ai-bench.yml), and it is the smallest file.
   */
  urls: [
    "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_0.gguf",
    "https://huggingface.co/QuantFactory/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct.Q4_0.gguf",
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
/** Tokens in the model's memory, so the next reflection reuses the rules. */
let inMemory: number[] = [];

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
  inMemory = [];
  return w;
}

export async function unloadModel() {
  const e = engine;
  engine = null;
  inMemory = [];
  if (e) await (await e.catch(() => null))?.exit();
}

/** How many of the retrieved passages the AI reads: fewer means a faster answer on a phone. */
export const REFLECTION_PASSAGES = 3;
/** Most tokens the model may write to finish one sentence. */
export const CLAUSE_TOKENS = 48;
/** Longest verse text the model reads, in words (each word costs time on a phone). */
export const VERSE_WORDS = 35;
export const SAMPLING = { temp: 0.35, top_p: 0.9, top_k: 40, penalty_repeat: 1.15 };

/**
 * The rules the model is given. Strict on purpose: it may only say what the verses given to it
 * clearly say. The app also enforces this (checkReflection drops sentences that cite other
 * verses, copy the verses out, or excuse sin) and always lists the verses used as links.
 */
export const SYSTEM_PROMPT = [
  "You are a gentle Catholic spiritual companion inside the Sinner's Help app.",
  "Use ONLY the Bible verses given in the message. They are the only source you may use.",
  "Never mention any other verse, book, story, saint or teaching. Never invent a verse.",
  "Say only what the given verses clearly say. Do not add ideas, promises or rules that are not in them. If you are not sure a verse means something, do not say it.",
  "Tone: gentle, clear and hopeful. Never harsh, frightening or scrupulous.",
  "Suggest only the prayers listed in the message.",
  "Write in English, in 3 to 5 short sentences, speaking to the person as 'you'.",
  "Say in your own words what the verses mean for the person's situation. Do not copy the verses out.",
].join("\n");

export interface ContextPassage {
  /** e.g. "Matthew 6:25-27" */
  ref: string;
  key: string;
  text: string;
}

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export function buildPrompt(
  question: string,
  passages: ContextPassage[],
  practices: string[],
  maxWords = VERSE_WORDS,
): string {
  const verses = passages.map((p) => {
    const words = p.text.split(/\s+/);
    const text = words.length > maxWords ? `${words.slice(0, maxWords).join(" ")}…` : p.text;
    return `${p.ref}: "${text}"`;
  });
  return [
    `My situation: ${question.trim()}`,
    "",
    "Bible verses:",
    ...verses,
    ...(practices.length ? ["", `Prayers that may help: ${practices.join("; ")}.`] : []),
    "",
    "Using only these verses, tell me in simple words what each one means for my situation.",
  ].join("\n");
}

/**
 * The conversation the model reads: the rules, then this question with its verses. (A worked
 * example was tried: the model copied its ideas into unrelated answers, and it made the prompt
 * twice as long to read on a phone.)
 */
export function reflectionChat(
  question: string,
  passages: ContextPassage[],
  practices: string[],
  maxWords = VERSE_WORDS,
): ChatTurn[] {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildPrompt(question, passages, practices, maxWords) },
  ];
}

/** The first passages found, with their Catholic Public Domain Version text, for the model. */
export async function reflectionContext(keys: string[]): Promise<ContextPassage[]> {
  const out: ContextPassage[] = [];
  for (const key of keys.slice(0, REFLECTION_PASSAGES)) {
    const [book, ch, from, , to] = spanOf(key);
    const chapter = (await getSource().book(book))[ch - 1] ?? [];
    // Lamentations' verses start with their Hebrew letter ("TETH. "), which the model would copy.
    const text = chapter
      .slice(from - 1, to)
      .map((v) => v.replace(/^[A-Z]{2,}\.\s+/, ""))
      .join(" ");
    out.push({ key, ref: refOfKey(key), text });
  }
  return out;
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

export interface WrittenRef {
  book: string;
  ch: number;
  v: number;
  /** Last verse of a range like "Matthew 6:25-27"; the same as `v` for one verse. */
  to: number;
}

/** A reflection cut into plain text and the verse references written in it, to show as links. */
export function refSegments(
  text: string,
): ({ text: string } | { text: string; ref: WrittenRef })[] {
  const out: ({ text: string } | { text: string; ref: WrittenRef })[] = [];
  let at = 0;
  for (const m of text.matchAll(REF)) {
    const ref = referencesIn(m[0])[0];
    if (!ref || m.index === undefined) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ text: m[0], ref });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Book and chapter:verse references written in a text, e.g. "Matthew 6:34". */
export function referencesIn(text: string): WrittenRef[] {
  const out: WrittenRef[] = [];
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
    if (book)
      out.push({ book: book.id, ch: Number(m[2]), v: Number(m[3]), to: Number(m[4] ?? m[3]) });
  }
  return out;
}

/**
 * Where the reflection ends: the model's own list of references (the app shows tappable ones),
 * or a chat marker such as "<|im_end|>" written out as text, after which it would make up a
 * new turn of the conversation.
 */
const END = /\n\s*(?:bible\s+)?(?:verses?|references?|sources?)(?:\s+used)?\s*:|<\|/i;
const LABEL = /^\s*(?:bible\s+)?(?:verses?|references?)\s*:\s*/i;

const words = (s: string) =>
  s
    .replace(REF, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/** Share of the words that are part of a run of 4 or more words copied from the verses. */
function copiedShare(w: string[], grams: Set<string>): number {
  if (w.length < 4) return 0;
  const hit = new Array<boolean>(w.length).fill(false);
  for (let i = 0; i + 4 <= w.length; i++)
    if (grams.has(w.slice(i, i + 4).join(" "))) hit.fill(true, i, i + 4);
  return hit.filter(Boolean).length / w.length;
}

/**
 * Sentences the app never shows: ones about the app or the model's instructions (a small model
 * sometimes repeats them), and ones saying something is not a sin, which it cannot judge.
 */
const OFF_LIMITS =
  /\bspeak to me\b|\bas 'you'|\b(?:the|this) app\b|sinner'?s (?:cure|help)|\bmy situation\b|\bsimple words\b|\bprayers that may help\b|\b(?:is|are|was|were)(?:\s+not|n't)\s+(?:itself\s+|always\s+|really\s+|a\s+)*sin(?:ful|s)?\b|\bnot a sin\b|\bno sin\b|\bonly (?:the|these) (?:given )?verses\b|\b(?:the )?given verses\b|\bverses given\b/i;

export interface CheckedReflection {
  text: string;
  /** Keys of the given passages the reflection referred to. */
  used: string[];
  /** Sentences removed because they cited verses that were not given. */
  removed: number;
  /** Sentences removed because they only copied a verse out. */
  copied: number;
  /** Sentences removed because they were about the app or its instructions, or excused a sin. */
  offLimits: number;
}

/**
 * Keeps the reflection inside the given verses: drops the model's own reference list (the app shows
 * the real one), removes any sentence that cites a verse it was not given or only copies a verse
 * out, and notes which given passages it used. An answer that is mostly copied comes back empty.
 */
export function checkReflection(
  raw: string,
  passages: { key: string; text?: string }[],
): CheckedReflection {
  const passageOf = (book: string, ch: number, v: number) =>
    passages.find((p) => {
      const [b, c, vs = ""] = p.key.split(".");
      const [a = "0", z] = vs.split("-");
      return b === book && Number(c) === ch && v >= Number(a) && v <= Number(z ?? a);
    });
  // A range counts only if both its ends are in verses the model was given.
  const inside = (r: WrittenRef) =>
    passageOf(r.book, r.ch, r.to) ? passageOf(r.book, r.ch, r.v) : undefined;
  const grams = new Set<string>();
  for (const p of passages) {
    const w = words(p.text ?? "");
    for (let i = 0; i + 4 <= w.length; i++) grams.add(w.slice(i, i + 4).join(" "));
  }
  const body = (raw.trimStart().split(END)[0] ?? "")
    .replace(LABEL, "")
    .replace(/\[\d+\]\s*/g, "")
    .replace(/(^|\s)\d\)\s+/g, "$1")
    .trim();
  const used = new Set<string>();
  let removed = 0;
  let copied = 0;
  let offLimits = 0;
  const sentences = body.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [];
  const kept = sentences.filter((s) => {
    const refs = referencesIn(s);
    if (refs.some((r) => !inside(r))) {
      removed++;
      return false;
    }
    if (OFF_LIMITS.test(s)) {
      offLimits++;
      return false;
    }
    const w = words(s);
    if (w.length >= 8 && copiedShare(w, grams) >= 0.8) {
      copied++;
      return false;
    }
    for (const r of refs) used.add(inside(r)!.key);
    return true;
  });
  for (const r of referencesIn(body)) {
    const p = inside(r);
    if (p) used.add(p.key);
  }
  const text = kept.join("").replace(/\s+/g, " ").trim();
  const mostlyCopied = copiedShare(words(text), grams) > 0.5;
  return { text: mostlyCopied ? "" : text, used: [...used], removed, copied, offLimits };
}

/**
 * A model the reflection is written with: the app's wllama here, or llama.cpp in the AI lab
 * (src/test/ai-lab.test.ts).
 */
export interface ModelWriter {
  /** Puts text into the model's context: first the prompt, then the words the app writes. */
  read(text: string): Promise<void>;
  /** Lets the model write until `done(text)` or `max` tokens, reporting the text as it grows. */
  write(
    max: number,
    done: (text: string) => boolean,
    onText: (text: string) => void,
  ): Promise<string>;
}

/** How each sentence starts; the app writes these, the model finishes them. */
export const LEADS = ["tells you that", "reminds you that", "shows you that"];
export const CLOSING = "Today, you can";

/** Whether the model has finished the sentence it is writing. */
export const endsSentence = (text: string) =>
  /\n|<\|/.test(text) ||
  (/[.!?]["”’)]*$/.test(text.trimEnd()) && text.trim().split(/\s+/).length >= 3);

/** The model's words up to the end of its first sentence; empty if too short to keep. */
export function finishClause(raw: string): string {
  let s = (raw.split(/\n|<\|/)[0] ?? "").trim();
  const end = /[.!?]["”’)]*(?=\s|$)/.exec(s);
  const ref = new RegExp(REF.source, "i").exec(s);
  if (ref && (!end || ref.index < end.index))
    // The model started on another verse itself; the app writes the next one.
    s = `${s.slice(0, ref.index).replace(/(?:[\s,;:–—-]|\b(?:and|but|while|as|in|also|so|then)\b)+$/i, "")}.`;
  else if (end) s = s.slice(0, end.index + end[0].length);
  else s = `${s.replace(/\s+\S*$/, "").replace(/[\s,;:–—-]+$/, "")}.`;
  return s.split(/\s+/).length >= 3 ? s : "";
}

/**
 * Writes the reflection a sentence at a time. A small model left to itself often speaks as the
 * person, copies the verses or recites its rules, so the app starts each sentence with a verse it
 * was given ("Matthew 6:34 tells you that") and the model only finishes it; the last sentence
 * starts "Today, you can". Every reference in the answer is one the app wrote.
 */
export async function guidedReflection(
  model: ModelWriter,
  prompt: string,
  passages: ContextPassage[],
  onText: (text: string) => void,
): Promise<string> {
  await model.read(prompt);
  let out = "";
  const sentence = async (lead: string) => {
    const gap = out ? " " : "";
    await model.read(gap + lead);
    const raw = await model.write(CLAUSE_TOKENS, endsSentence, (t) =>
      onText(`${out}${gap}${lead} ${t.trim()}`),
    );
    const clause = finishClause(raw);
    if (clause) out += `${gap}${lead} ${clause}`;
    onText(out);
  };
  for (const [i, p] of passages.entries()) await sentence(`${p.ref} ${LEADS[i % LEADS.length]}`);
  await sentence(CLOSING);
  return out;
}

function wllamaWriter(w: Wllama, signal: AbortSignal): ModelWriter {
  let first = true;
  const stopped = () => new DOMException("Stopped", "AbortError");
  return {
    async read(text) {
      let tokens = await w.tokenize(text, true);
      if (first) {
        first = false;
        if (w.mustAddBosToken() && tokens[0] !== w.getBOS()) tokens.unshift(w.getBOS());
        await w.samplingInit(SAMPLING);
        // Keep what the last reflection left in memory as far as it matches (at least one token
        // is read again, so the model has something to continue from).
        let keep = 0;
        while (
          keep < Math.min(inMemory.length, tokens.length - 1) &&
          inMemory[keep] === tokens[keep]
        )
          keep++;
        try {
          await w.kvRemove(keep, -1);
        } catch {
          await w.kvClear();
          keep = 0;
        }
        inMemory = inMemory.slice(0, keep);
        tokens = tokens.slice(keep);
      }
      await w.samplingAccept(tokens);
      await w.decode(tokens, { abortSignal: signal });
      inMemory.push(...tokens);
    },
    async write(max, done, onText) {
      let bytes = new Uint8Array(0);
      let text = "";
      const utf8 = new TextDecoder();
      for (let i = 0; i < max; i++) {
        if (signal.aborted) throw stopped();
        const { token, piece } = await w.samplingSample();
        if (w.isTokenEOG(token)) break;
        await w.samplingAccept([token]);
        await w.decode([token], { abortSignal: signal });
        inMemory.push(token);
        const next = new Uint8Array(bytes.length + piece.length);
        next.set(bytes);
        next.set(piece, bytes.length);
        bytes = next;
        text = utf8.decode(bytes);
        onText(text);
        if (done(text)) break;
      }
      return text;
    },
  };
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
  // Fit the prompt and the answer in the context window: shorten the verses, then use fewer.
  const room =
    w.getLoadedContextInfo().n_ctx - (REFLECTION_PASSAGES + 1) * (CLAUSE_TOKENS + 12) - 16;
  let use = passages.slice(0, REFLECTION_PASSAGES);
  let maxWords = VERSE_WORDS;
  const format = () => w.formatChat(reflectionChat(question, use, practices, maxWords), true);
  let prompt = await format();
  while ((await w.tokenize(prompt, true)).length > room) {
    if (maxWords > 25) maxWords = Math.floor(maxWords * 0.7);
    else if (use.length > 1) use = use.slice(0, -1);
    else break;
    prompt = await format();
  }
  const stop = signal ?? new AbortController().signal;
  try {
    const raw = await guidedReflection(wllamaWriter(w, stop), prompt, use, (text) =>
      onText(checkReflection(text, use).text),
    );
    return checkReflection(raw, use);
  } catch (e) {
    // Memory may now differ from what was noted; the next reflection reads everything again.
    inMemory = [];
    throw e;
  }
}

/** The name a verse key is shown with, e.g. "Psalm 23:1-3". */
export function refOfKey(key: string): string {
  const [b = "", c, vs] = key.split(".");
  const name = b === "PSA" ? "Psalm" : (bookById(b)?.name ?? b);
  return `${name} ${c}:${vs}`;
}
