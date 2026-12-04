/**
 * Turns a question into a meaning vector on the phone with all-MiniLM-L6-v2 (public/models/minilm,
 * downloaded by scripts/fetch-models.sh) and ONNX Runtime Web (WebAssembly, one thread, no internet).
 * Loads on first use. If the model files are missing (e.g. a dev build without them), meaning
 * search is skipped and Ask Scripture uses words and topics only.
 */
import { WordPiece, meanPool } from "./wordpiece";
import { getSource } from "./source";

type Ort = typeof import("onnxruntime-web");
interface Encoder {
  ort: Ort;
  session: import("onnxruntime-web").InferenceSession;
  tok: WordPiece;
}

let loading: Promise<Encoder | null> | null = null;
/** Set when loading failed; the next question tries again. */
let failed = false;

async function loadEncoder(): Promise<Encoder | null> {
  try {
    const [ort, wasm] = await Promise.all([
      import("onnxruntime-web/wasm") as Promise<Ort>,
      import("onnxruntime-web/ort-wasm-simd-threaded.wasm?url"),
    ]);
    ort.env.wasm.wasmPaths = { wasm: (wasm as { default: string }).default };
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    const src = getSource();
    const [model, vocab] = await Promise.all([
      src.bytes("models/minilm/model.onnx"),
      src.text("models/minilm/vocab.txt"),
    ]);
    const session = await ort.InferenceSession.create(new Uint8Array(model), {
      executionProviders: ["wasm"],
    });
    return { ort, session, tok: WordPiece.fromText(vocab) };
  } catch (e) {
    console.warn("Meaning search is not available:", e);
    failed = true;
    loading = null;
    return null;
  }
}

/** Starts loading the model in the background (call when the Ask screen opens). */
export function warmUpEncoder() {
  const src = getSource();
  if (src.embed) return;
  loading ??= loadEncoder();
}

export async function embedQuestion(text: string): Promise<Float32Array | null> {
  const src = getSource();
  if (src.embed) return src.embed(text);
  loading ??= loadEncoder();
  const enc = await loading;
  if (!enc) return null;
  const ids = enc.tok.encode(text, 128);
  const n = ids.length;
  const big = (f: (i: number) => number) =>
    BigInt64Array.from({ length: n }, (_, i) => BigInt(f(i)));
  const out = await enc.session.run({
    input_ids: new enc.ort.Tensor(
      "int64",
      big((i) => ids[i] ?? 0),
      [1, n],
    ),
    attention_mask: new enc.ort.Tensor(
      "int64",
      big(() => 1),
      [1, n],
    ),
    token_type_ids: new enc.ort.Tensor(
      "int64",
      big(() => 0),
      [1, n],
    ),
  });
  const hidden = out["last_hidden_state"]?.data as Float32Array | undefined;
  return hidden ? meanPool(hidden, n, 384) : null;
}

export const meaningSearchAvailable = () => !failed;
