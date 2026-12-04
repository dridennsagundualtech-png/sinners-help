/**
 * The Ethiopian canon, as a reference library only. It is kept apart from the Catholic Bible on
 * purpose: it is not a TranslationId, so it can never be chosen as the app's Bible or become the
 * default, and the Mass readings, Rosary, Bible search and Ask Scripture (and its AI) never read
 * it. Only the reader at /more/ethiopic imports this module (checked by src/test/ethiopic.test.ts).
 *
 * Files: public/ethiopic/index.json (EthiopicIndex) and public/ethiopic/<ID>.json (chapters of
 * verses, like public/bible), built from public-domain English texts by scripts/ethiopic/build.py
 * (workflow sinners-cure-ethiopic-data.yml). They ship inside the app: no internet needed.
 * Stored: localStorage "sc.ethiopicShown" (boolean, default true): whether the More page shows
 * the reference section.
 */
import { useEffect, useState } from "react";
import { useLocal } from "@/lib/storage";

export type EthiopicGroup = "shared" | "extra";

export interface EthiopicBook {
  id: string;
  name: string;
  /** "shared": also in the Catholic Bible. "extra": in the Ethiopian canon only (extra-canonical). */
  group: EthiopicGroup;
  /** Key into EthiopicIndex.sources. */
  source: string;
  chapters: number;
  note?: string;
}

export interface EthiopicIndex {
  sources: Record<string, string>;
  books: EthiopicBook[];
  /** Books of the Ethiopian canon with no free English text the app can include. */
  unavailable: { name: string; group: "extra" | "broader"; why: string }[];
}

export const ETHIOPIC_NAME = "Ethiopian Orthodox Tewahedo (Reference)";
export const ETHIOPIC_SHOWN_KEY = "sc.ethiopicShown";
export const useEthiopicShown = () => useLocal<boolean>(ETHIOPIC_SHOWN_KEY, true);

const url = (file: string) => `${import.meta.env.BASE_URL}ethiopic/${file}.json`;

let indexPromise: Promise<EthiopicIndex> | null = null;
export function loadEthiopicIndex(): Promise<EthiopicIndex> {
  indexPromise ??= fetch(url("index")).then((r) => {
    if (!r.ok) throw new Error("Missing ethiopic index");
    return r.json() as Promise<EthiopicIndex>;
  });
  indexPromise.catch(() => (indexPromise = null));
  return indexPromise;
}

/** Brenton's text marks its footnotes with a lone "*"; the notes themselves are not included. */
export const cleanVerse = (s: string) => s.replace(/\s*\*\s*/g, " ").trim();

const books = new Map<string, Promise<string[][]>>();
export function loadEthiopicBook(id: string): Promise<string[][]> {
  let p = books.get(id);
  if (!p) {
    p = fetch(url(id)).then((r) => {
      if (!r.ok) throw new Error(`Missing ethiopic ${id}`);
      return r.json() as Promise<string[][]>;
    });
    p.catch(() => books.delete(id));
    books.set(id, p);
  }
  return p;
}

/** undefined while loading, null if it could not be opened. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): T | null | undefined {
  const [v, setV] = useState<T | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setV(undefined);
    load().then(
      (x) => live && setV(x),
      () => live && setV(null),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}

export const useEthiopicIndex = () => useAsync(loadEthiopicIndex, []);
export const useEthiopicChapter = (id: string, ch: number) =>
  useAsync(() => loadEthiopicBook(id).then((b) => b[ch - 1] ?? []), [id, ch]);

/** The Hebrew number (used by the app's Catholic Bible) of a Greek-numbered psalm. */
export function hebrewPsalm(n: number): string {
  if (n <= 8 || n >= 148) return String(n);
  if (n === 9) return "9-10";
  if (n <= 112) return String(n + 1);
  if (n === 113) return "114-115";
  if (n === 114 || n === 115) return "116";
  if (n <= 145) return String(n + 1);
  return "147";
}
