/**
 * The two searches of the Bible page: verses with the exact words, and the best passages by meaning.
 * The last results are kept while the app is open, so going back to a search shows the same list at
 * the same place.
 */
import { useEffect, useState } from "react";
import { searchBible, useTranslation, type SearchHit } from "@/data/bible";
import { retrieve, type Passage } from "./counsel/retrieve";

interface Words {
  id: string;
  hits: SearchHit[];
  done: boolean;
}
let lastWords: Words | null = null;

export function useWordSearch(query: string): { hits: SearchHit[]; done: boolean } {
  const [tr] = useTranslation();
  const q = query.trim();
  const id = `${tr}|${q.toLowerCase()}`;
  const [found, setFound] = useState(lastWords);
  useEffect(() => {
    if (q.length < 2 || (lastWords?.id === id && lastWords.done)) {
      setFound(lastWords);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      void searchBible(q, {
        signal: ctrl.signal,
        onHits: (hits, done) => {
          if (!ctrl.signal.aborted) setFound((lastWords = { id, hits, done }));
        },
      });
    }, 250);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [id, q]);
  if (q.length < 2) return { hits: [], done: true };
  return found?.id === id ? found : { hits: [], done: false };
}

interface Best {
  q: string;
  passages: Passage[];
}
let lastBest: Best | null = null;

/** Undefined while searching. */
export function useBestMatches(query: string): Passage[] | undefined {
  const q = query.trim();
  const [best, setBest] = useState(lastBest);
  useEffect(() => {
    if (q.length < 3 || lastBest?.q === q) {
      setBest(lastBest);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      void retrieve(q, { mode: "search", passages: 6 }).then(
        (r) => live && setBest((lastBest = { q, passages: r.passages })),
        () => live && setBest((lastBest = { q, passages: [] })),
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);
  if (q.length < 3) return [];
  return best?.q === q ? best.passages : undefined;
}
