// Builds the verse vectors for meaning search (Ask Scripture and Bible search).
// Each verse of the Catholic Public Domain Version (modern English, so modern questions match it)
// is turned into a 384-number vector by all-MiniLM-L6-v2, the same model the app runs on the phone
// for the question. Very short verses get the verse before them as context.
//
// Writes public/search/ (kept in git; format in src/data/README.md):
//   keys.bin     Uint16 [count x 3]  book index (src/data/books.ts order), chapter, verse
//   vectors.bin  Int8   [count x 384] vector / scale, rounded
//   scales.bin   Float32 [count]     per-verse scale (value = int8 * scale)
//   meta.json    model id, dim, count
//
// Usage: bash scripts/fetch-models.sh && bun scripts/build-embeddings.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as ort from "onnxruntime-node";
import { WordPiece, meanPool } from "../src/lib/counsel/wordpiece";

const ROOT = new URL("..", import.meta.url).pathname;
const MODEL = `${ROOT}public/models/minilm/model.onnx`;
const VOCAB = `${ROOT}public/models/minilm/vocab.txt`;
const OUT = `${ROOT}public/search`;
const DIM = 384;
const BATCH = 64;
export const MODEL_ID = "all-MiniLM-L6-v2/q8@afdb6f1a0e45b715";

const booksSrc = readFileSync(`${ROOT}src/data/books.ts`, "utf8");
const BOOK_IDS = [...booksSrc.matchAll(/\["([0-9A-Z]{3})", "/g)].map((m) => m[1]!);
if (BOOK_IDS.length !== 73) throw new Error(`expected 73 books, found ${BOOK_IDS.length}`);

interface Item {
  b: number;
  c: number;
  v: number;
  text: string;
}
const items: Item[] = [];
BOOK_IDS.forEach((id, b) => {
  const chapters = JSON.parse(
    readFileSync(`${ROOT}public/bible/cpdv/${id}.json`, "utf8"),
  ) as string[][];
  chapters.forEach((verses, ci) =>
    verses.forEach((text, vi) => {
      if (!text) return;
      const prev = vi > 0 ? verses[vi - 1] : undefined;
      const short = text.split(/\s+/).length < 10;
      items.push({ b, c: ci + 1, v: vi + 1, text: short && prev ? `${prev} ${text}` : text });
    }),
  );
});

const tok = WordPiece.fromText(readFileSync(VOCAB, "utf8"));
const session = await ort.InferenceSession.create(MODEL, {
  intraOpNumThreads: 4,
  executionProviders: ["cpu"],
});

const keys = new Uint16Array(items.length * 3);
const vectors = new Int8Array(items.length * DIM);
const scales = new Float32Array(items.length);
const started = Date.now();

for (let start = 0; start < items.length; start += BATCH) {
  const batch = items.slice(start, start + BATCH);
  const ids = batch.map((it) => tok.encode(it.text, 128));
  const len = Math.max(...ids.map((x) => x.length));
  const flat = (f: (row: number[], i: number) => number) =>
    BigInt64Array.from({ length: batch.length * len }, (_, k) => {
      const r = Math.floor(k / len);
      const i = k % len;
      return BigInt(f(ids[r]!, i));
    });
  const out = await session.run({
    input_ids: new ort.Tensor(
      "int64",
      flat((row, i) => row[i] ?? tok.pad),
      [batch.length, len],
    ),
    attention_mask: new ort.Tensor(
      "int64",
      flat((row, i) => (i < row.length ? 1 : 0)),
      [batch.length, len],
    ),
    token_type_ids: new ort.Tensor(
      "int64",
      flat(() => 0),
      [batch.length, len],
    ),
  });
  const hidden = out["last_hidden_state"]!.data as Float32Array;
  batch.forEach((it, r) => {
    const n = ids[r]!.length;
    const vec = meanPool(hidden, n, DIM, r * len * DIM);
    let max = 0;
    for (const x of vec) max = Math.max(max, Math.abs(x));
    const scale = max / 127 || 1;
    const row = start + r;
    for (let d = 0; d < DIM; d++) vectors[row * DIM + d] = Math.round(vec[d]! / scale);
    scales[row] = scale;
    keys.set([it.b, it.c, it.v], row * 3);
  });
  if ((start / BATCH) % 50 === 0) {
    const done = start + batch.length;
    const secs = (Date.now() - started) / 1000;
    console.log(`${done}/${items.length} verses, ${secs.toFixed(0)} s`);
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/keys.bin`, keys);
writeFileSync(`${OUT}/vectors.bin`, vectors);
writeFileSync(`${OUT}/scales.bin`, scales);
writeFileSync(
  `${OUT}/meta.json`,
  JSON.stringify(
    { model: MODEL_ID, dim: DIM, count: items.length, text: "cpdv", books: BOOK_IDS },
    null,
    1,
  ),
);
console.log(`wrote ${items.length} verse vectors to ${OUT}`);
