// @vitest-environment node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { setSearchSource } from "@/lib/counsel/source";
import { detectCrisis, retrieve } from "@/lib/counsel/retrieve";
import { parseQuestion, stem } from "@/lib/counsel/lexicon";
import { WordPiece, meanPool } from "@/lib/counsel/wordpiece";

const PUB = `${process.cwd()}/public/`;
const toBuf = (b: Buffer) =>
  b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
const HAS_MODEL = existsSync(`${PUB}models/minilm/model.onnx`);

beforeAll(async () => {
  let embed: ((t: string) => Promise<Float32Array | null>) | undefined;
  if (HAS_MODEL) {
    const ort = await import("onnxruntime-node");
    const session = await ort.InferenceSession.create(`${PUB}models/minilm/model.onnx`);
    const tok = WordPiece.fromText(readFileSync(`${PUB}models/minilm/vocab.txt`, "utf8"));
    embed = async (text) => {
      const ids = tok.encode(text, 128);
      const n = ids.length;
      const big = (f: (i: number) => number) =>
        BigInt64Array.from({ length: n }, (_, i) => BigInt(f(i)));
      const out = await session.run({
        input_ids: new ort.Tensor(
          "int64",
          big((i) => ids[i] ?? 0),
          [1, n],
        ),
        attention_mask: new ort.Tensor(
          "int64",
          big(() => 1),
          [1, n],
        ),
        token_type_ids: new ort.Tensor(
          "int64",
          big(() => 0),
          [1, n],
        ),
      });
      return meanPool(out["last_hidden_state"]!.data as Float32Array, n, 384);
    };
  }
  setSearchSource({
    bytes: async (p) => toBuf(readFileSync(`${PUB}${p}`)),
    text: async (p) => readFileSync(`${PUB}${p}`, "utf8"),
    book: async (id) =>
      JSON.parse(readFileSync(`${PUB}bible/cpdv/${id}.json`, "utf8")) as string[][],
    embed: embed ?? (async () => null),
  });
});

describe("question parsing", () => {
  it("stems word forms together", () => {
    expect(stem("worried")).toBe(stem("worry"));
    expect(stem("sinned")).toBe(stem("sin"));
  });
  it("reads Tagalog words as English", () =>
    expect(parseQuestion("Nag-aalala ako sa kinabukasan").english).toContain("future"));
  it("notices danger to life", () => {
    expect(detectCrisis("I want to kill myself")).toBe(true);
    expect(detectCrisis("Gusto ko nang mamatay")).toBe(true);
    expect(detectCrisis("I'm anxious about my exam")).toBe(false);
  });
});

const CASES: [string, string][] = [
  ["I'm struggling with the sin of lust", "lust"],
  ["I feel abandoned by God", "abandoned"],
  ["How do I forgive someone who hurt me deeply?", "forgive"],
  ["I'm anxious about the future", "anxiety"],
  ["Prayer feels empty and dry lately", "dryness"],
  ["My mother died last week", "grief"],
  ["Nag-aalala ako sa kinabukasan", "anxiety"],
  ["Hindi ko mapatawad ang asawa ko", "forgive"],
  ["Malungkot ako, namatay ang nanay ko", "grief"],
  ["Lagi akong natutukso sa porno", "lust"],
];

describe("Ask Scripture retrieval", () => {
  const log: string[] = [];
  for (const [q, topic] of CASES) {
    it(`"${q}" finds ${topic}`, async () => {
      const r = await retrieve(q);
      log.push(
        `## ${q}\n topics: ${r.topics.map((t) => `${t.topic.id}:${t.score.toFixed(2)}`).join(", ")}\n ${r.passages.map((p) => `${p.key} [${p.sources.join("+")}]`).join("\n ")}`,
      );
      expect(r.topics.map((t) => t.topic.id)).toContain(topic);
      expect(r.passages.length).toBeGreaterThanOrEqual(3);
    });
  }
  it.skipIf(!HAS_MODEL)("finds verses by meaning when no situation matches", async () => {
    const r = await retrieve("My boss treats me unfairly and I feel like quitting");
    log.push(
      `## boss\n topics: ${r.topics.map((t) => t.topic.id).join(",")}\n ${r.passages.map((p) => `${p.key} [${p.sources.join("+")}]`).join("\n ")}`,
    );
    expect(r.meaning).toBe(true);
    expect(r.passages.length).toBeGreaterThanOrEqual(3);
  });
  it("writes a report", () => {
    if (process.env["COUNSEL_REPORT"]) writeFileSync(process.env["COUNSEL_REPORT"], log.join("\n"));
  });
});
