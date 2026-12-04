import { Link } from "@tanstack/react-router";
import { BookHeart, ChevronRight } from "@/components/icons";
import { useEffect, useState } from "react";
import { usePassage, type PassageSpan } from "@/data/bible";
import { bookById } from "@/data/books";
import { VerseSpan } from "./verse-actions";
import { retrieve, type Passage } from "@/lib/counsel/retrieve";
import { t } from "@/lib/lang";

/** "Matthew 6:25-27", "Psalm 23:1" */
export function spanLabel([book, c, v1, , v2]: PassageSpan): string {
  const name = book === "PSA" ? "Psalm" : (bookById(book)?.name ?? book);
  return `${name} ${c}:${v1}${v2 > v1 ? `-${v2}` : ""}`;
}

/** A passage with its verses (in the chosen translation); the reference opens the Bible there. */
export function PassageView({
  span,
  selected,
  onSelect,
  compact = false,
}: {
  span: PassageSpan;
  selected?: string | undefined;
  onSelect?: (v: { key: string; text: string }) => void;
  compact?: boolean;
}) {
  const verses = usePassage([span]);
  const [book, c, v1] = span;
  return (
    <div>
      <Link
        to="/bible"
        search={{ book, ch: c, v: v1 }}
        className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
      >
        {spanLabel(span)} <ChevronRight className="size-4" aria-hidden />
      </Link>
      <div className={compact ? "font-serif text-[1.15rem] leading-snug" : "scripture"}>
        {verses === undefined && <span className="text-muted-foreground">…</span>}
        {verses?.map((v) =>
          onSelect ? (
            <VerseSpan
              key={v.key}
              vkey={v.key}
              n={v.v}
              text={v.text}
              selected={selected === v.key}
              onSelect={() => onSelect(v)}
            />
          ) : (
            <span key={v.key}>
              <sup className="mr-1 font-sans text-[0.62em] font-semibold text-rubric">{v.v}</sup>
              {v.text}{" "}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** Floating "Ask Scripture" button, above the bottom tabs. */
export function AskFab() {
  return (
    <Link
      to="/counsel"
      className="fixed bottom-[calc(5rem+max(env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px)))] right-4 z-30 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)] active:scale-[0.98]"
    >
      <BookHeart className="size-5" aria-hidden />
      {t("Ask Scripture", "Magtanong sa Kasulatan")}
    </Link>
  );
}

/** Bible search: best passages by meaning and words, above the exact-word results. */
export function BestMatches({ query }: { query: string }) {
  const [state, setState] = useState<{ q: string; passages: Passage[] } | null>(null);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setState(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      void retrieve(q, { mode: "search", passages: 6 }).then(
        (r) => live && setState({ q, passages: r.passages }),
      );
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);
  if (!state || state.q !== query.trim() || !state.passages.length) return null;
  return (
    <section className="mb-6">
      <h2 className="rubric">{t("Best matches", "Pinakaangkop")}</h2>
      <ul className="mt-1 divide-y border-y">
        {state.passages.map((p) => (
          <li key={p.key} className="py-2">
            <PassageView span={p.span} compact />
          </li>
        ))}
      </ul>
      <Link
        to="/counsel"
        search={{ q: query.trim() }}
        className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
      >
        {t("Ask Scripture about this", "Itanong ito sa Kasulatan")}{" "}
        <ChevronRight className="size-5" aria-hidden />
      </Link>
    </section>
  );
}
