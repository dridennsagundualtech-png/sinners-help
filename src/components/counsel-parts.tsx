import { Link } from "@tanstack/react-router";
import { BookHeart, ChevronRight } from "@/components/icons";
import { usePassage, type PassageSpan } from "@/data/bible";
import { bookById } from "@/data/books";
import { VerseSpan, type VersePicks } from "./verse-actions";
import { t } from "@/lib/lang";

/** "Matthew 6:25-27", "Psalm 23:1" */
export function spanLabel([book, c, v1, , v2]: PassageSpan): string {
  const name = book === "PSA" ? "Psalm" : (bookById(book)?.name ?? book);
  return `${name} ${c}:${v1}${v2 > v1 ? `-${v2}` : ""}`;
}

/** A passage with its verses (in the chosen translation); the reference opens the Bible there. */
export function PassageView({
  span,
  sel,
  compact = false,
}: {
  span: PassageSpan;
  /** Makes the verses tappable (useVersePicks). */
  sel?: VersePicks;
  compact?: boolean;
}) {
  const verses = usePassage([span]);
  const [book, c, v1, , v2] = span;
  return (
    <div>
      <Link
        to="/bible"
        search={{ book, ch: c, v: v1, ...(v2 > v1 ? { to: v2 } : {}) }}
        className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
      >
        {spanLabel(span)} <ChevronRight className="size-4" aria-hidden />
      </Link>
      <div className={compact ? "font-serif text-lead leading-snug" : "scripture"}>
        {verses === undefined && <span className="text-muted-foreground">…</span>}
        {verses?.map((v) =>
          sel ? (
            <VerseSpan
              key={v.key}
              vkey={v.key}
              n={v.v}
              text={v.text}
              selected={sel.has(v.key)}
              onSelect={() => sel.tap(v)}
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
      className="fixed bottom-[calc(var(--above-nav)+16px)] right-4 z-30 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)] active:scale-[0.98]"
    >
      <BookHeart className="size-5" aria-hidden />
      {t("Ask Scripture", "Magtanong sa Kasulatan")}
    </Link>
  );
}
