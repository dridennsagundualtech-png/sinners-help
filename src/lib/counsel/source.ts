/**
 * Where Ask Scripture reads its files. In the app everything comes from the bundled files next to
 * index.html (public/); tests swap these for Node readers with setSearchSource().
 */
import { loadBook } from "@/data/bible";

export interface SearchSource {
  /** A bundled binary file, path relative to public/ (e.g. "search/keys.bin"). */
  bytes(path: string): Promise<ArrayBuffer>;
  /** A bundled text file, path relative to public/. */
  text(path: string): Promise<string>;
  /** One book of the Catholic Public Domain Version, [chapter][verse]. */
  book(id: string): Promise<string[][]>;
  /** Optional replacement for the on-phone question encoder (tests use onnxruntime-node). */
  embed?: (text: string) => Promise<Float32Array | null>;
}

const base = () => (typeof import.meta !== "undefined" && import.meta.env?.BASE_URL) || "./";

const browserSource: SearchSource = {
  async bytes(path) {
    const r = await fetch(`${base()}${path}`);
    if (!r.ok) throw new Error(`Missing ${path}`);
    return r.arrayBuffer();
  },
  async text(path) {
    const r = await fetch(`${base()}${path}`);
    if (!r.ok) throw new Error(`Missing ${path}`);
    return r.text();
  },
  book: (id) => loadBook(id, "cpdv"),
};

let source: SearchSource = browserSource;

export function setSearchSource(s: Partial<SearchSource>) {
  source = { ...browserSource, ...s };
}

export const getSource = () => source;
