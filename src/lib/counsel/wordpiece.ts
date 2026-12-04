/**
 * BERT (uncased) WordPiece tokenizer for all-MiniLM-L6-v2.
 * Shared by the app (query side) and scripts/build-embeddings.ts (verse side), so a question
 * and a verse are always split the same way. Vocabulary: public/models/minilm/vocab.txt.
 */

const MAX_CHARS_PER_WORD = 100;

const isPunct = (ch: string): boolean => {
  const cp = ch.codePointAt(0) ?? 0;
  return (
    (cp >= 33 && cp <= 47) ||
    (cp >= 58 && cp <= 64) ||
    (cp >= 91 && cp <= 96) ||
    (cp >= 123 && cp <= 126) ||
    /\p{P}/u.test(ch)
  );
};

/** Lowercase, strip accents, split on spaces and punctuation (BERT "basic" tokenizer). */
export function basicTokens(text: string): string[] {
  let clean = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0 || cp === 0xfffd) continue;
    if (/\s/u.test(ch)) clean += " ";
    else if (/\p{C}/u.test(ch)) continue;
    else clean += ch;
  }
  clean = clean
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();
  const out: string[] = [];
  for (const word of clean.split(/\s+/)) {
    if (!word) continue;
    let cur = "";
    for (const ch of word) {
      if (isPunct(ch)) {
        if (cur) out.push(cur);
        out.push(ch);
        cur = "";
      } else cur += ch;
    }
    if (cur) out.push(cur);
  }
  return out;
}

export class WordPiece {
  private readonly ids = new Map<string, number>();
  readonly cls: number;
  readonly sep: number;
  readonly unk: number;
  readonly pad: number;

  constructor(vocab: string[]) {
    vocab.forEach((tok, i) => this.ids.set(tok, i));
    this.cls = this.ids.get("[CLS]") ?? 101;
    this.sep = this.ids.get("[SEP]") ?? 102;
    this.unk = this.ids.get("[UNK]") ?? 100;
    this.pad = this.ids.get("[PAD]") ?? 0;
  }

  static fromText(vocabText: string): WordPiece {
    return new WordPiece(vocabText.split("\n").map((l) => l.replace(/\r$/, "")));
  }

  private word(w: string): number[] {
    const chars = [...w];
    if (chars.length > MAX_CHARS_PER_WORD) return [this.unk];
    const out: number[] = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length;
      let found: number | undefined;
      while (start < end) {
        const piece = (start > 0 ? "##" : "") + chars.slice(start, end).join("");
        const id = this.ids.get(piece);
        if (id !== undefined) {
          found = id;
          break;
        }
        end--;
      }
      if (found === undefined) return [this.unk];
      out.push(found);
      start = end;
    }
    return out;
  }

  /** `[CLS] … [SEP]`, at most `maxTokens` ids. */
  encode(text: string, maxTokens = 128): number[] {
    const body = basicTokens(text)
      .flatMap((w) => this.word(w))
      .slice(0, maxTokens - 2);
    return [this.cls, ...body, this.sep];
  }
}

/** Mean of token vectors (mask applied), then L2 normalisation. `hidden` is [n, dim]. */
export function meanPool(hidden: Float32Array, n: number, dim: number, offset = 0): Float32Array {
  const v = new Float32Array(dim);
  for (let t = 0; t < n; t++) {
    const base = offset + t * dim;
    for (let d = 0; d < dim; d++) v[d]! += hidden[base + d]!;
  }
  let norm = 0;
  for (let d = 0; d < dim; d++) {
    v[d]! /= n;
    norm += v[d]! * v[d]!;
  }
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < dim; d++) v[d]! /= norm;
  return v;
}
