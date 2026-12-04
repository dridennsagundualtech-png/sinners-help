/**
 * Keyword search (BM25) over the Catholic Public Domain Version, built on the phone the first time
 * it is needed (about a second) and kept in memory. Words are stemmed (lexicon.ts) so "worry",
 * "worried" and "worries" all match.
 */
import { BOOKS } from "@/data/books";
import { STOPWORDS, stem } from "./lexicon";
import { getSource } from "./source";
import { bookWeight, type Scored } from "./vectors";

interface KeywordIndex {
  keys: string[];
  lengths: Uint16Array;
  avg: number;
  postings: Map<string, { docs: number[]; tfs: number[] }>;
}

let building: Promise<KeywordIndex | null> | null = null;

const WORD = /[a-z']+/g;

export function verseTerms(text: string): string[] {
  const out: string[] = [];
  for (const w of text.toLowerCase().match(WORD) ?? []) {
    const clean = w.replace(/'/g, "");
    if (clean.length < 3 || STOPWORDS.has(clean)) continue;
    out.push(stem(clean));
  }
  return out;
}

async function build(): Promise<KeywordIndex | null> {
  try {
    const src = getSource();
    const books = await Promise.all(BOOKS.map((b) => src.book(b.id)));
    const keys: string[] = [];
    const lengths: number[] = [];
    const postings = new Map<string, { docs: number[]; tfs: number[] }>();
    books.forEach((chapters, bi) => {
      const id = BOOKS[bi]!.id;
      chapters.forEach((verses, ci) =>
        verses.forEach((text, vi) => {
          if (!text) return;
          const doc = keys.length;
          keys.push(`${id}.${ci + 1}.${vi + 1}`);
          const terms = verseTerms(text);
          lengths.push(terms.length);
          const tf = new Map<string, number>();
          for (const t of terms) tf.set(t, (tf.get(t) ?? 0) + 1);
          for (const [t, n] of tf) {
            let p = postings.get(t);
            if (!p) postings.set(t, (p = { docs: [], tfs: [] }));
            p.docs.push(doc);
            p.tfs.push(n);
          }
        }),
      );
    });
    const avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
    return { keys, lengths: Uint16Array.from(lengths), avg, postings };
  } catch {
    building = null;
    return null;
  }
}

export function warmUpKeywords() {
  building ??= build();
}

/** BM25 over stemmed terms; narrative books count a little less. */
export async function keywordSearch(terms: string[], k: number): Promise<Scored[]> {
  if (!terms.length) return [];
  building ??= build();
  const idx = await building;
  if (!idx) return [];
  const N = idx.keys.length;
  const k1 = 1.2;
  const b = 0.75;
  const scores = new Map<number, number>();
  for (const term of new Set(terms)) {
    const p = idx.postings.get(term);
    if (!p) continue;
    const idf = Math.log(1 + (N - p.docs.length + 0.5) / (p.docs.length + 0.5));
    p.docs.forEach((doc, i) => {
      const tf = p.tfs[i] ?? 0;
      const len = idx.lengths[doc] ?? 0;
      const s = (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * len) / idx.avg));
      scores.set(doc, (scores.get(doc) ?? 0) + s);
    });
  }
  return [...scores]
    .map(([doc, s]) => {
      const key = idx.keys[doc]!;
      return { key, score: s * (0.7 + 0.3 * bookWeight(key.split(".")[0] ?? "")) };
    })
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}
