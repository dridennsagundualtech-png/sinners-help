/**
 * Hybrid retrieval for Ask Scripture and Bible search. Three lists are merged with reciprocal-rank
 * fusion: hand-picked verses of the situations a question matches (data/counsel-topics.ts),
 * meaning search over every verse (vectors.ts) and keyword search (keyword.ts). Neighbouring hits
 * are joined into passages. Everything runs on the phone; nothing is sent anywhere.
 */
import { COUNSEL_TOPICS, CRISIS_WORDS, type CounselTopic } from "@/data/counsel-topics";
import { VERSES } from "@/data/verses";
import type { PassageSpan } from "@/data/bible";
import { parseQuestion, stem, type ParsedQuestion } from "./lexicon";
import {
  centroid,
  cosine,
  loadVerseIndex,
  meaningSearch,
  relatedOf,
  type VerseIndex,
} from "./vectors";
import { keywordSearch } from "./keyword";

export type HitSource = "topic" | "meaning" | "words";

export interface Passage {
  span: PassageSpan;
  /** e.g. "Matthew 6:25-27" is made by the screen from span; this is "MAT.6.25-27". */
  key: string;
  score: number;
  sources: HitSource[];
}

export interface Retrieval {
  question: string;
  parsed: ParsedQuestion;
  topics: { topic: CounselTopic; score: number }[];
  passages: Passage[];
  /** Whether meaning search (the on-phone model) took part. */
  meaning: boolean;
  /** The question mentions danger to life or abuse: show where to get help first. */
  crisis: boolean;
}

/** "MAT.6.25-27" -> ["MAT", 6, 25, 6, 27] */
export function spanOf(key: string): PassageSpan {
  const [book = "", ch = "1", vs = "1"] = key.split(".");
  const [a = "1", b] = vs.split("-");
  return [book, Number(ch), Number(a), Number(ch), Number(b ?? a)];
}

export function keyOfSpan([book, c1, v1, , v2]: PassageSpan): string {
  return v2 > v1 ? `${book}.${c1}.${v1}-${v2}` : `${book}.${c1}.${v1}`;
}

const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? [];

function phraseIn(haystack: string[], phrase: string[]): boolean {
  if (!phrase.length) return false;
  outer: for (let i = 0; i + phrase.length <= haystack.length; i++) {
    for (let j = 0; j < phrase.length; j++) if (haystack[i + j] !== phrase[j]) continue outer;
    return true;
  }
  return false;
}

export function detectCrisis(question: string): boolean {
  const words = tokens(question);
  return CRISIS_WORDS.some((w) => phraseIn(words, tokens(w)));
}

const centroids = new Map<string, Float32Array | null>();

function topicCentroid(index: VerseIndex, topic: CounselTopic): Float32Array | null {
  if (!centroids.has(topic.id)) {
    const rows: number[] = [];
    for (const k of topic.verses) {
      const [b, c, v1, , v2] = spanOf(k);
      for (let v = v1; v <= v2; v++) {
        const r = index.rowOf.get(`${b}.${c}.${v}`);
        if (r !== undefined) rows.push(r);
      }
    }
    centroids.set(topic.id, centroid(index, rows));
  }
  return centroids.get(topic.id) ?? null;
}

/** Scores every topic: words in the question, plus closeness of meaning when the model ran. */
export function scoreTopics(
  parsed: ParsedQuestion,
  vector: Float32Array | null,
  index: VerseIndex | null,
) {
  const english = tokens(parsed.english).map(stem);
  const original = tokens(parsed.lower);
  return COUNSEL_TOPICS.map((topic) => {
    let score = 0;
    const seen = new Set<string>();
    const hit = (phrase: string[], haystack: string[]) => {
      const id = phrase.join(" ");
      if (seen.has(id) || !phraseIn(haystack, phrase)) return;
      seen.add(id);
      score += (phrase.length > 1 ? 2 : 1) * (topic.weight ?? 1);
    };
    for (const w of topic.words) hit(tokens(w).map(stem), english);
    for (const w of topic.tl) hit(tokens(w), original);
    if (vector && index) {
      const c = topicCentroid(index, topic);
      if (c) score += Math.max(0, cosine(vector, c) - 0.3) * 8;
    }
    return { topic, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
}

const KNOWN = new Set<string>();
function knownVerses(): Set<string> {
  if (!KNOWN.size) {
    for (const t of COUNSEL_TOPICS)
      for (const k of t.verses) {
        const [b, c, v1, , v2] = spanOf(k);
        for (let v = v1; v <= v2; v++) KNOWN.add(`${b}.${c}.${v}`);
      }
    for (const v of VERSES) KNOWN.add(v.key.split("-")[0]!);
  }
  return KNOWN;
}

export interface RetrieveOptions {
  /** "counsel": a few passages, led by the matching situations. "search": more single verses. */
  mode?: "counsel" | "search";
  passages?: number;
}

export async function retrieve(question: string, opts: RetrieveOptions = {}): Promise<Retrieval> {
  const mode = opts.mode ?? "counsel";
  const parsed = parseQuestion(question);
  const crisis = detectCrisis(question);
  const [meaning, words] = await Promise.all([
    meaningSearch(parsed.english, 60, knownVerses()),
    keywordSearch(parsed.terms, 60),
  ]);
  const index = meaning.index ?? (await loadVerseIndex());
  const scored = scoreTopics(parsed, meaning.vector, index);
  const best = scored[0]?.score ?? 0;
  const topics = scored
    .filter((t, i) => t.score >= 1 && (i === 0 || (i < 2 && t.score >= best * 0.6)))
    .slice(0, 2);

  // Units: a hand-picked range counts as one unit; other hits are single verses.
  const unitOf = new Map<string, string>();
  for (const { topic } of topics)
    for (const k of topic.verses) {
      const [b, c, v1, , v2] = spanOf(k);
      for (let v = v1; v <= v2; v++)
        if (!unitOf.has(`${b}.${c}.${v}`)) unitOf.set(`${b}.${c}.${v}`, k);
    }
  const fused = new Map<string, { score: number; sources: Set<HitSource> }>();
  const add = (verseOrUnit: string, rank: number, weight: number, src: HitSource) => {
    const unit = unitOf.get(verseOrUnit) ?? verseOrUnit;
    const f = fused.get(unit) ?? { score: 0, sources: new Set<HitSource>() };
    f.score += weight / (30 + rank);
    f.sources.add(src);
    fused.set(unit, f);
  };
  topics.forEach(({ topic }, ti) =>
    topic.verses.forEach((k, r) => add(k, r, ti === 0 ? 1.6 : 1.0, "topic")),
  );
  meaning.hits.forEach((h, r) => add(h.key, r, 1.0, "meaning"));
  words.forEach((h, r) => add(h.key, r, mode === "search" ? 1.0 : 0.6, "words"));

  const ranked = [...fused].sort((a, b) => b[1].score - a[1].score);
  const max = opts.passages ?? (mode === "search" ? 20 : 5);
  const passages: Passage[] = [];
  for (const [unit, f] of ranked) {
    const span = spanOf(unit);
    const near = passages.find(
      (p) =>
        p.span[0] === span[0] &&
        p.span[1] === span[1] &&
        span[2] <= p.span[4] + 2 &&
        span[4] >= p.span[2] - 2,
    );
    if (near) {
      near.span = [
        span[0],
        span[1],
        Math.min(near.span[2], span[2]),
        span[1],
        Math.max(near.span[4], span[4]),
      ];
      near.key = keyOfSpan(near.span);
      for (const s of f.sources) if (!near.sources.includes(s)) near.sources.push(s);
      continue;
    }
    if (passages.length >= max) continue;
    passages.push({ span, key: keyOfSpan(span), score: f.score, sources: [...f.sources] });
  }
  return { question, parsed, topics, passages, meaning: meaning.vector !== null, crisis };
}

/** Related verses for the "Go deeper" list: cross-references of the passages, without repeats. */
export async function relatedFor(passages: Passage[], max = 6): Promise<string[]> {
  const index = await loadVerseIndex();
  if (!index) return [];
  const have = new Set(passages.map((p) => p.key));
  const out: string[] = [];
  for (const p of passages) {
    const [b, c, v1] = p.span;
    for (const r of relatedOf(index, `${b}.${c}.${v1}`)) {
      const [rb, rc, rv] = r.key.split(".");
      const key = r.length > 0 ? `${rb}.${rc}.${rv}-${Number(rv) + r.length}` : r.key;
      if (have.has(key) || out.includes(key)) continue;
      out.push(key);
      if (out.length >= max) return out;
    }
  }
  return out;
}
