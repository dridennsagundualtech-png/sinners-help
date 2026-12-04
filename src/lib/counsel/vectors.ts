/**
 * Meaning search over every verse. The verse vectors (public/search, built by
 * scripts/build-embeddings.ts) are compared with the vector of the question.
 */
import { getSource } from "./source";
import { embedQuestion } from "./embedder";

export interface VerseIndex {
  count: number;
  dim: number;
  books: string[];
  keys: Uint16Array;
  vectors: Int8Array;
  scales: Float32Array;
  related: { offsets: Uint32Array; targets: Uint16Array; lengths: Uint8Array } | null;
  /** "BOOK.c.v" -> row */
  rowOf: Map<string, number>;
}

let loading: Promise<VerseIndex | null> | null = null;

export function loadVerseIndex(): Promise<VerseIndex | null> {
  loading ??= (async () => {
    try {
      const src = getSource();
      const meta = JSON.parse(await src.text("search/meta.json")) as {
        count: number;
        dim: number;
        books: string[];
      };
      const [keys, vectors, scales] = await Promise.all([
        src.bytes("search/keys.bin"),
        src.bytes("search/vectors.bin"),
        src.bytes("search/scales.bin"),
      ]);
      let related: VerseIndex["related"] = null;
      try {
        const buf = await src.bytes("search/related.bin");
        const n = meta.count + 1;
        const offsets = new Uint32Array(buf.slice(0, n * 4));
        const m = offsets[meta.count] ?? 0;
        related = {
          offsets,
          targets: new Uint16Array(buf.slice(n * 4, n * 4 + m * 2)),
          lengths: new Uint8Array(buf.slice(n * 4 + m * 2, n * 4 + m * 3)),
        };
      } catch {
        related = null;
      }
      const idx: VerseIndex = {
        count: meta.count,
        dim: meta.dim,
        books: meta.books,
        keys: new Uint16Array(keys),
        vectors: new Int8Array(vectors),
        scales: new Float32Array(scales),
        related,
        rowOf: new Map(),
      };
      for (let r = 0; r < idx.count; r++) idx.rowOf.set(keyOfRow(idx, r), r);
      return idx;
    } catch {
      loading = null;
      return null;
    }
  })();
  return loading;
}

export function keyOfRow(idx: VerseIndex, row: number): string {
  const b = idx.keys[row * 3] ?? 0;
  return `${idx.books[b]}.${idx.keys[row * 3 + 1]}.${idx.keys[row * 3 + 2]}`;
}

export function dotRow(idx: VerseIndex, q: Float32Array, row: number): number {
  const o = row * idx.dim;
  let s = 0;
  for (let d = 0; d < idx.dim; d++) s += (q[d] ?? 0) * (idx.vectors[o + d] ?? 0);
  return s * (idx.scales[row] ?? 0);
}

/** Normalised mean of some verses' vectors (for a topic). */
export function centroid(idx: VerseIndex, rows: number[]): Float32Array | null {
  if (!rows.length) return null;
  const v = new Float32Array(idx.dim);
  for (const r of rows) {
    const o = r * idx.dim;
    const s = idx.scales[r] ?? 0;
    for (let d = 0; d < idx.dim; d++) v[d] = (v[d] ?? 0) + (idx.vectors[o + d] ?? 0) * s;
  }
  let norm = 0;
  for (let d = 0; d < idx.dim; d++) norm += (v[d] ?? 0) ** 2;
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < idx.dim; d++) v[d] = (v[d] ?? 0) / norm;
  return v;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let d = 0; d < a.length; d++) s += (a[d] ?? 0) * (b[d] ?? 0);
  return s;
}

/** How much a book usually helps someone asking for counsel (narrative and law books less). */
const BOOK_WEIGHT: Record<string, number> = {
  LEV: 0.55,
  NUM: 0.55,
  JDG: 0.6,
  "1SA": 0.65,
  "2SA": 0.65,
  "1KI": 0.6,
  "2KI": 0.55,
  "1CH": 0.5,
  "2CH": 0.55,
  EZR: 0.55,
  NEH: 0.6,
  EST: 0.6,
  "1MA": 0.6,
  "2MA": 0.65,
  JDT: 0.65,
  JOS: 0.65,
  EXO: 0.75,
  GEN: 0.8,
  DEU: 0.85,
  RUT: 0.75,
  TOB: 0.8,
  SNG: 0.6,
  EZK: 0.75,
  DAN: 0.75,
  JOB: 0.85,
  ACT: 0.9,
  REV: 0.85,
  NAM: 0.6,
  OBA: 0.6,
  HAB: 0.8,
  ZEP: 0.75,
  HAG: 0.7,
  ZEC: 0.8,
  MAL: 0.8,
  AMO: 0.75,
  JON: 0.8,
  MIC: 0.85,
  JOL: 0.85,
  HOS: 0.85,
  JER: 0.85,
  BAR: 0.85,
  LAM: 0.9,
};
export const bookWeight = (book: string) => BOOK_WEIGHT[book] ?? 1;

export interface Scored {
  key: string;
  score: number;
}

/** Best verses by meaning. `boost` adds to verses known to help (curated topics, daily verses). */
export async function meaningSearch(
  question: string,
  k: number,
  boost?: Set<string>,
): Promise<{ hits: Scored[]; vector: Float32Array | null; index: VerseIndex | null }> {
  const [index, vector] = await Promise.all([loadVerseIndex(), embedQuestion(question)]);
  if (!index || !vector) return { hits: [], vector, index };
  const top: Scored[] = [];
  let floor = -Infinity;
  for (let r = 0; r < index.count; r++) {
    const book = index.books[index.keys[r * 3] ?? 0] ?? "";
    let s = dotRow(index, vector, r) - 0.1 * (1 - bookWeight(book));
    if (s <= floor) continue;
    const key = keyOfRow(index, r);
    if (boost?.has(key)) s += 0.03;
    top.push({ key, score: s });
    if (top.length > k * 2) {
      top.sort((a, b) => b.score - a.score);
      top.length = k;
      floor = top[k - 1]?.score ?? -Infinity;
    }
  }
  top.sort((a, b) => b.score - a.score);
  return { hits: top.slice(0, k), vector, index };
}

/** Related verses (cross-references) of a verse: [key, extra verses] pairs. */
export function relatedOf(index: VerseIndex, key: string): { key: string; length: number }[] {
  const row = index.rowOf.get(key);
  if (row === undefined || !index.related) return [];
  const { offsets, targets, lengths } = index.related;
  const out: { key: string; length: number }[] = [];
  for (let j = offsets[row] ?? 0; j < (offsets[row + 1] ?? 0); j++) {
    out.push({ key: keyOfRow(index, targets[j] ?? 0), length: lengths[j] ?? 0 });
  }
  return out;
}
