/**
 * Lets tests use Ask Scripture's real data from public/ in Node: the bundled files, the Catholic
 * Public Domain Version, and the question encoder through onnxruntime-node when
 * public/models/minilm is there (scripts/fetch-models.sh); without it, meaning search is skipped.
 */
import { existsSync, readFileSync } from "node:fs";
import { setSearchSource } from "@/lib/counsel/source";
import { WordPiece, meanPool } from "@/lib/counsel/wordpiece";

export const PUB = `${process.cwd()}/public/`;
export const HAS_MODEL = existsSync(`${PUB}models/minilm/model.onnx`);

const toBuf = (b: Buffer) =>
  b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

export async function installNodeSearchSource(): Promise<void> {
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
}
