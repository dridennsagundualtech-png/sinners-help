import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
  X,
} from "@/components/icons";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Btn, IconBtn, ListenButton, Page, btnClass } from "@/components/app-ui";
import { AskBox, PassageView } from "@/components/counsel-parts";
import { VerseActions, VerseSpan, useVersePicks } from "@/components/verse-actions";
import { PRAYERS } from "@/data/prayers";
import { BOOKS, bookById, type Testament } from "@/data/books";
import {
  TRANSLATIONS,
  openAt,
  plainText,
  refLabel,
  useChapter,
  useTranslation,
  verseKey,
  type SearchHit,
  type TranslationId,
} from "@/data/bible";
import { useStayAwake } from "@/lib/awake";
import { useBackCloses, useBackTo } from "@/lib/back";
import { useBestMatches, useWordSearch } from "@/lib/bible-search";
import { useLastRead } from "@/lib/bible-store";
import { daysToRead, finishDay, readingsLabel, usePlanProgress } from "@/lib/plans-store";
import { findRefs, refName, type FoundRef } from "@/lib/find-ref";
import { TEXT_SCALES, textSizeName, useSettings } from "@/lib/settings";
import { useStartAt } from "@/lib/start-at";
import { t as l } from "@/lib/lang";
import { makeReading } from "@/lib/read-along";

interface BibleSearch {
  book?: string;
  ch?: number;
  v?: number;
  /** Last verse of a range that starts at `v`. */
  to?: number;
  /** Opens the chapter at this verse without marking it ("Continue reading"). */
  at?: number;
  /** The list of books: what is searched for, the book whose chapters are open, the tab. */
  q?: string;
  open?: string;
  tab?: Testament;
}

export const Route = createFileRoute("/bible")({
  validateSearch: (s: Record<string, unknown>): BibleSearch => {
    const out: BibleSearch = {};
    if (typeof s["book"] === "string") out.book = s["book"];
    const ch = Number(s["ch"]);
    if (ch > 0) out.ch = ch;
    const v = Number(s["v"]);
    if (v > 0) out.v = v;
    const to = Number(s["to"]);
    if (out.v && to > out.v) out.to = to;
    const at = Number(s["at"]);
    if (!out.v && at > 0) out.at = at;
    // Numbers arrive parsed: a search for 23 is still text.
    const q = s["q"];
    if ((typeof q === "string" && q) || typeof q === "number") out.q = String(q).slice(0, 200);
    if (typeof s["open"] === "string") out.open = s["open"];
    if (s["tab"] === "OT" || s["tab"] === "NT") out.tab = s["tab"];
    return out;
  },
  component: BiblePage,
});

function BiblePage() {
  const { book, ch, v, to, at } = Route.useSearch();
  const b = book ? bookById(book) : undefined;
  if (b && ch && ch >= 1 && ch <= b.chapters)
    return <Reader bookId={b.id} ch={ch} verse={v ?? 0} to={to ?? v ?? 0} at={at ?? 0} />;
  return <Library />;
}

const isChapter = (page: string) => page.startsWith("/bible?") && /[?&]book=/.test(page);

function Library() {
  const { q: inUrl = "", open, tab: chosen } = Route.useSearch();
  const tab = chosen ?? (open ? bookById(open)?.testament : undefined) ?? "NT";
  const navigate = useNavigate();
  // The search, tab and open book are kept in this page's address, so Back finds them again.
  const keep = (search: BibleSearch) =>
    void navigate({ to: "/bible", search, replace: true, resetScroll: false });
  const [query, setQuery] = useState(inUrl);
  const written = useRef(inUrl);
  useEffect(() => {
    if (inUrl === written.current) return;
    written.current = inUrl;
    setQuery(inUrl);
  }, [inUrl]);
  const write = () => {
    if (query === written.current) return;
    written.current = query;
    keep(query.trim() ? { q: query } : {});
  };
  useEffect(() => {
    const timer = setTimeout(write, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const searching = query.trim().length >= 2;
  useBackCloses(searching, () => setQuery(""));
  const refs = useMemo(() => findRefs(query), [query]);
  const [tr] = useTranslation();

  return (
    <Page
      title={l("Holy Bible", "Banal na Bibliya")}
      subtitle={l(
        `${TRANSLATIONS[tr].name} · all 73 books`,
        `${TRANSLATIONS[tr].name} · lahat ng 73 aklat (sa Ingles)`,
      )}
    >
      <label className="flex min-h-12 items-center gap-2 rounded-xl border border-control bg-card px-4">
        <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            const first = refs[0];
            if (e.key !== "Enter") return;
            e.currentTarget.blur();
            write();
            if (first?.ch) void navigate({ to: "/bible", search: { ...first } });
          }}
          placeholder={l("Search, or type John 3:16", "Maghanap, o i-type ang Juan 3:16")}
          className="min-w-0 flex-1 bg-transparent py-3 outline-none"
          aria-label={l("Search the Bible and prayers", "Maghanap sa Bibliya at mga dasal")}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={l("Clear search", "Burahin ang hinahanap")}
            className="-mr-3 flex size-11 shrink-0 items-center justify-center text-muted-foreground"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </label>

      {searching ? (
        <Results query={query} refs={refs} />
      ) : (
        <>
          <ContinueReading />
          <AskBox className="mt-3" />
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="tablist">
            {(["OT", "NT"] as Testament[]).map((x) => (
              <button
                key={x}
                type="button"
                role="tab"
                aria-selected={tab === x}
                onClick={() => keep({ tab: x })}
                className={`min-h-11 rounded-lg font-semibold ${tab === x ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
              >
                {x === "OT"
                  ? l("Old Testament", "Lumang Tipan")
                  : l("New Testament", "Bagong Tipan")}
              </button>
            ))}
          </div>

          <ul className="mt-4 divide-y border-y">
            {BOOKS.filter((bk) => bk.testament === tab).map((bk) => (
              <li key={bk.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                  onClick={() => keep(open === bk.id ? { tab } : { tab, open: bk.id })}
                  aria-expanded={open === bk.id}
                >
                  <span className="font-serif text-lead">{bk.name}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {bk.chapters}
                    <ChevronDown
                      className={`size-5 transition-transform ${open === bk.id ? "rotate-180" : ""}`}
                      aria-hidden
                    />
                  </span>
                </button>
                {open === bk.id && <ChapterGrid bookId={bk.id} />}
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

function ContinueReading() {
  const [last] = useLastRead();
  const book = last ? bookById(last.book) : undefined;
  if (!last || !book) return null;
  return (
    <Link
      to="/bible"
      search={{ book: last.book, ch: last.ch, ...(last.v ? { at: last.v } : {}) }}
      className="card-surface mt-5 flex min-h-16 items-center justify-between p-4"
    >
      <span>
        <span className="block text-small text-muted-foreground">
          {l("Continue reading", "Ituloy ang pagbasa")}
        </span>
        <span className="font-serif text-heading font-semibold">
          {refName({ book: last.book, ch: last.ch, ...(last.v ? { v: last.v } : {}) })}
        </span>
      </span>
      <ChevronRight className="size-6 text-primary" aria-hidden />
    </Link>
  );
}

/** How many verses with the exact words are shown above the best matches. */
const FIRST_EXACT = 5;

/** What a search finds: a typed reference, prayers, and verses by their words and their meaning. */
function Results({ query, refs }: { query: string; refs: FoundRef[] }) {
  // "John 3:16" names a passage; a word search for it would only bring up wrong verses.
  const passageOnly = refs.some((r) => r.ch !== undefined || r.over !== undefined);
  const words = useWordSearch(passageOnly ? "" : query);
  const best = useBestMatches(passageOnly ? "" : query);
  const q = plainText(query.trim());
  const prayers = passageOnly
    ? []
    : PRAYERS.filter((p) => plainText(p.title).includes(q) || plainText(p.text).includes(q));
  // Typed as a phrase, the verses that say exactly this come first.
  const phrase = q.includes(" ");
  const exact = !passageOnly && (
    <ExactVerses key={q} q={q} hits={words.hits} done={words.done} first={phrase} />
  );
  const none = !passageOnly && words.done && best?.length === 0 && !words.hits.length;
  return (
    <div className="mt-5">
      {refs.length > 0 && <GoTo refs={refs} />}
      {phrase && exact}
      {best && best.length > 0 && (
        <section className="mb-6">
          <h2 className="rubric">{l("Best matches", "Pinakaangkop")}</h2>
          <ul className="mt-1 divide-y border-y">
            {best.map((p) => (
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
            {l("Ask Scripture about this", "Itanong ito sa Kasulatan")}{" "}
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </section>
      )}
      {prayers.length > 0 && (
        <section className="mb-6">
          <h2 className="rubric">{l("Prayers", "Mga Dasal")}</h2>
          <ul className="mt-1 divide-y border-y">
            {prayers.map((p) => (
              <li key={p.id}>
                <Link
                  to="/prayers/$id"
                  params={{ id: p.id }}
                  className="flex min-h-12 items-center justify-between gap-3 py-2 font-serif text-lead"
                >
                  {p.title}{" "}
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!phrase && exact}
      {none && prayers.length === 0 && refs.length === 0 && (
        <p className="mt-4 text-muted-foreground">
          {l(
            'Nothing found. Try fewer or older words, like "thee" or "charity".',
            'Walang nahanap. Ang Bibliya ay nasa Ingles: subukan ang mas kaunti o lumang salita, gaya ng "thee" o "charity".',
          )}
        </p>
      )}
    </div>
  );
}

/** Verses that have the words exactly as typed. `first`: shown above the best matches, so kept short. */
function ExactVerses({
  q,
  hits,
  done,
  first,
}: {
  q: string;
  hits: SearchHit[];
  done: boolean;
  first: boolean;
}) {
  const [all, setAll] = useState(false);
  if (hits.length === 0)
    return done || first ? null : (
      <p className="text-muted-foreground">{l("Searching…", "Naghahanap…")}</p>
    );
  const shown = first && !all ? hits.slice(0, FIRST_EXACT) : hits;
  const count = `${hits.length}${hits.length >= 200 ? "+" : ""}`;
  return (
    <section className="mb-6">
      <h2 className="rubric">
        {l("These words", "Ang mga salitang ito")} · {count}{" "}
        {l(hits.length === 1 ? "verse" : "verses", "talata")}
        {!done ? l(" so far…", " sa ngayon…") : ""}
      </h2>
      <ul className="mt-1 divide-y border-y">
        {shown.map((h) => (
          <li key={h.key}>
            <Link to="/bible" search={openAt([h.key])} className="block py-3">
              <p className="font-semibold text-primary">{refLabel(h.key)}</p>
              <p className="font-serif text-lead leading-snug">
                <Marked text={h.text} q={q} />
              </p>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length < hits.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
        >
          {l(`Show all ${count}`, `Ipakita lahat (${count})`)}{" "}
          <ChevronDown className="size-5" aria-hidden />
        </button>
      )}
    </section>
  );
}

/** A verse with the searched words marked. */
function Marked({ text, q }: { text: string; q: string }) {
  const plain = plainText(text);
  const parts: ReactNode[] = [];
  let from = 0;
  for (let i = plain.indexOf(q); i >= 0; i = plain.indexOf(q, from)) {
    parts.push(
      text.slice(from, i),
      <mark key={i} className="rounded-sm bg-accent text-inherit">
        {text.slice(i, i + q.length)}
      </mark>,
    );
    from = i + q.length;
  }
  return (
    <>
      {parts}
      {text.slice(from)}
    </>
  );
}

/** The passages a typed reference names, each with its first words. */
function GoTo({ refs }: { refs: FoundRef[] }) {
  return (
    <section className="mb-6">
      <h2 className="rubric">{l("Go to", "Pumunta sa")}</h2>
      <ul className="mt-1 divide-y border-y">
        {refs.map((r) => (
          <li key={r.book}>
            {r.ch ? <PassageRow found={{ ...r, ch: r.ch }} /> : <BookRow found={r} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PassageRow({ found }: { found: FoundRef & { ch: number } }) {
  const verses = useChapter(found.book, found.ch);
  // A verse the chapter doesn't have ("John 3:99") opens the chapter instead.
  const missing = !!found.v && !!verses && found.v > verses.length;
  const at = missing ? { book: found.book, ch: found.ch } : found;
  const text = verses
    ?.slice((at.v ?? 1) - 1, at.v ? (at.to ?? at.v) : 1)
    .filter(Boolean)
    .join(" ");
  return (
    <Link to="/bible" search={{ ...at }} className="flex items-center gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-primary">{refName(at)}</span>
        {missing && (
          <span className="block text-small text-muted-foreground">
            {l(
              `${refName(at)} has ${verses.length} verses.`,
              `May ${verses.length} talata ang ${refName(at)}.`,
            )}
          </span>
        )}
        {text && <span className="line-clamp-4 font-serif text-lead leading-snug">{text}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** A book typed by name, or with a chapter it doesn't have: choose the chapter here. */
function BookRow({ found }: { found: FoundRef }) {
  const book = bookById(found.book)!;
  return (
    <div className="pt-3">
      <p className="font-semibold text-primary">{book.name}</p>
      <p className="mb-3 text-small text-muted-foreground">
        {found.over
          ? l(
              `There is no chapter ${found.over}. ${book.name} has ${book.chapters}.`,
              `Walang kabanata ${found.over}. May ${book.chapters} kabanata ang ${book.name}.`,
            )
          : l("Choose a chapter", "Pumili ng kabanata")}
      </p>
      <ChapterGrid bookId={book.id} />
    </div>
  );
}

function ChapterGrid({ bookId, current }: { bookId: string; current?: number }) {
  const bk = bookById(bookId)!;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(max(2.7rem,44px),1fr))] gap-2 pb-4">
      {Array.from({ length: bk.chapters }, (_, i) => i + 1).map((c) => (
        <Link
          key={c}
          to="/bible"
          search={{ book: bookId, ch: c }}
          className={`flex min-h-12 items-center justify-center rounded-lg font-medium ${c === current ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
        >
          {c}
        </Link>
      ))}
    </div>
  );
}

/** The Latin (Douay-Rheims) number of a psalm, for readers who know the older numbering. */
function vulgatePsalm(n: number): string {
  if (n <= 8 || n >= 148) return String(n);
  if (n === 9 || n === 10) return "9";
  if (n <= 113) return String(n - 1);
  if (n === 114 || n === 115) return "113";
  if (n === 116) return "114-115";
  if (n <= 146) return String(n - 1);
  return "146-147";
}

/** The verse being read: the first below the header with more than its last line showing. */
function topVerse(book: string, ch: number): number {
  const from = 60 + 60 * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);
  for (const el of document.querySelectorAll(`[id^="${book}.${ch}."]`))
    if (el.getBoundingClientRect().bottom > from) return Number(el.id.split(".")[2]);
  return 0;
}

/** At the end of a chapter that belongs to the next day of a plan: what comes next in it. */
function PlanCard({ bookId, ch }: { bookId: string; ch: number }) {
  const [progress] = usePlanProgress();
  const here = daysToRead(progress).filter((d) =>
    d.readings.some((r) => r.book === bookId && r.chapter === ch),
  );
  return here.map((d) => {
    const i = d.readings.findIndex((r) => r.book === bookId && r.chapter === ch);
    const next = d.readings[i + 1];
    return (
      <section key={d.plan.id} className="card-surface mt-10 p-5">
        <h2 className="font-semibold">
          {d.plan.name} · {l("Day", "Araw")} {d.day + 1}
        </h2>
        <p className="mt-1 text-muted-foreground">
          {readingsLabel(d.readings)}
          {d.readings.length > 1 &&
            l(
              ` · chapter ${i + 1} of ${d.readings.length}`,
              ` · kabanata ${i + 1} sa ${d.readings.length}`,
            )}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {next && (
            <Link
              to="/bible"
              search={{ book: next.book, ch: next.chapter }}
              className={btnClass("primary", "flex-1")}
            >
              {l("Read", "Basahin ang")} {readingsLabel([next])}
            </Link>
          )}
          <Btn
            variant={next ? "outline" : "primary"}
            className="flex-1"
            onClick={() => finishDay(d)}
          >
            <Check className="size-5" aria-hidden /> {l("Mark day done", "Tapos na ang araw")}
          </Btn>
        </div>
      </section>
    );
  });
}

function Reader({
  bookId,
  ch,
  verse,
  to,
  at,
}: {
  bookId: string;
  ch: number;
  /** The verse or verses (`verse` to `to`) this was opened at, marked; 0 for none. */
  verse: number;
  to: number;
  /** The verse to start at when none is marked. */
  at: number;
}) {
  const book = bookById(bookId)!;
  const verses = useChapter(bookId, ch);
  const [, setLast] = useLastRead();
  const [tr, setTr] = useTranslation();
  const { settings, bumpText } = useSettings();
  const sel = useVersePicks();
  useStayAwake();
  const [panel, setPanel] = useState<"chapters" | "text" | null>(null);
  const picker = panel === "chapters";
  useBackCloses(panel !== null, () => setPanel(null));
  const back = useBackTo("/bible", l("All books", "Lahat ng aklat"), isChapter);

  useEffect(() => {
    sel.clear();
    setPanel((p) => (p === "chapters" ? null : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, ch, verse]);

  // "Continue reading" opens the chapter at the verse that was on top when it was left.
  useLayoutEffect(() => {
    setLast({ book: bookId, ch });
    const save = () => {
      const v = window.scrollY > 300 ? topVerse(bookId, ch) : 0;
      setLast({ book: bookId, ch, ...(v > 1 ? { v } : {}) });
    };
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      save();
    };
  }, [bookId, ch, setLast]);

  useStartAt(!!verses, `${bookId}.${ch}.${verse}`, () =>
    document
      .getElementById(verseKey(bookId, ch, verse || at))
      ?.scrollIntoView({ block: verse ? "center" : "start" }),
  );

  const idx = BOOKS.findIndex((b) => b.id === bookId);
  const pb = BOOKS[idx - 1];
  const nb = BOOKS[idx + 1];
  const prev = ch > 1 ? { book: bookId, ch: ch - 1 } : pb ? { book: pb.id, ch: pb.chapters } : null;
  const next =
    ch < book.chapters ? { book: bookId, ch: ch + 1 } : nb ? { book: nb.id, ch: 1 } : null;
  const name = book.id === "PSA" ? "Psalm" : book.name;
  // Read-along: the chapter heading, then every verse, as one reading.
  const rid = `bible-${bookId}-${ch}`;
  const reading = verses ? makeReading([`${name} ${ch}.`, ...verses]) : null;

  return (
    <main className="mx-auto max-w-xl pb-44">
      <header className="pt-safe sticky top-0 z-20 border-b bg-background/95 backdrop-blur-sm">
        <div className="flex items-center gap-1 px-2 py-1.5">
          <IconBtn label={back.label} onClick={back.go} className="text-foreground">
            <ChevronLeft className="size-6" aria-hidden />
          </IconBtn>
          <button
            type="button"
            onClick={() => setPanel(picker ? null : "chapters")}
            className="flex min-h-12 min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 text-left font-serif text-[min(1.35rem,6.4vw)] font-semibold"
            aria-expanded={picker}
          >
            <span className="truncate">{name}</span>
            <span className="shrink-0">{ch}</span>
            <ChevronDown
              className={`size-5 shrink-0 text-muted-foreground transition-transform ${picker ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={() => setPanel(panel === "text" ? null : "text")}
            aria-label={l("Text size and Bible", "Laki ng teksto at Bibliya")}
            aria-expanded={panel === "text"}
            className={`flex size-12 shrink-0 items-center justify-center rounded-full font-serif text-[22px] font-semibold ${panel === "text" ? "bg-secondary" : ""}`}
          >
            <span aria-hidden>
              <span className="text-[0.72em]">A</span>A
            </span>
          </button>
        </div>
        {panel === "text" && (
          <div className="flex items-center justify-between gap-2 border-t px-4 py-2">
            <IconBtn
              label={l("Smaller text", "Paliitin ang teksto")}
              onClick={() => bumpText(-1)}
              disabled={settings.textScale <= TEXT_SCALES[0]!}
              className="shrink-0 bg-secondary"
            >
              <Minus className="size-5" aria-hidden />
            </IconBtn>
            <p className="min-w-0 text-center font-medium" aria-live="polite">
              {textSizeName(settings.textScale)}
            </p>
            <IconBtn
              label={l("Larger text", "Palakihin ang teksto")}
              onClick={() => bumpText(1)}
              disabled={settings.textScale >= TEXT_SCALES[TEXT_SCALES.length - 1]!}
              className="shrink-0 bg-secondary"
            >
              <Plus className="size-5" aria-hidden />
            </IconBtn>
          </div>
        )}
        {panel === "text" && (
          <div
            className="flex flex-wrap gap-2 px-4 pb-3"
            role="group"
            aria-label={l("Bible", "Bibliya")}
          >
            {(Object.keys(TRANSLATIONS) as TranslationId[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tr === id}
                onClick={() => {
                  sel.clear();
                  setTr(id);
                }}
                className={`min-h-11 flex-auto rounded-lg border px-3 py-1.5 text-small font-semibold ${tr === id ? "border-foreground bg-card" : "border-transparent bg-secondary"}`}
              >
                {TRANSLATIONS[id].name}
              </button>
            ))}
          </div>
        )}
        {picker && (
          <div className="max-h-[60vh] overflow-y-auto border-t px-4 pt-3">
            <ChapterGrid bookId={bookId} current={ch} />
          </div>
        )}
      </header>

      <article className="px-4 pt-6">
        <h1 className="text-center font-serif text-page font-semibold leading-tight">
          {name} <span className="text-rubric">{ch}</span>
        </h1>
        <p className="mt-1 text-center text-small text-muted-foreground">
          {TRANSLATIONS[tr].name}
          {book.id === "PSA" && vulgatePsalm(ch) !== String(ch)
            ? l(
                ` · Psalm ${vulgatePsalm(ch)} in older Catholic Bibles`,
                ` · Salmo ${vulgatePsalm(ch)} sa mas lumang mga Bibliyang Katoliko`,
              )
            : ""}
        </p>
        {verses && verses.length > 0 && reading && (
          <div className="mb-5 mt-4 flex justify-center">
            <ListenButton
              id={rid}
              lang="en"
              text={reading.text}
              label={l("Listen to this chapter", "Pakinggan ang kabanatang ito")}
            />
          </div>
        )}
        {verses === undefined && (
          <p className="mt-6 text-center text-muted-foreground">{l("Opening…", "Binubuksan…")}</p>
        )}
        {verses === null && (
          <p className="mt-6 text-center text-muted-foreground">
            {l("This chapter couldn't be opened.", "Hindi mabuksan ang kabanatang ito.")}
          </p>
        )}
        {verses && (
          <div className="scripture">
            {verses.map((t, i) =>
              t ? (
                <VerseSpan
                  key={i + 1}
                  vkey={verseKey(bookId, ch, i + 1)}
                  n={i + 1}
                  text={t}
                  selected={sel.has(verseKey(bookId, ch, i + 1))}
                  flash={i + 1 >= verse && i + 1 <= to}
                  onSelect={() => sel.tap({ key: verseKey(bookId, ch, i + 1), text: t })}
                  rid={rid}
                  base={reading?.starts[i + 1]}
                />
              ) : null,
            )}
          </div>
        )}

        {verses && <PlanCard bookId={bookId} ch={ch} />}

        <div className="mt-10 flex flex-wrap justify-between gap-3">
          {prev ? (
            <Link to="/bible" search={prev} className={btnClass("outline", "px-4")}>
              <ChevronLeft className="size-5" aria-hidden /> {l("Previous", "Nakaraan")}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link to="/bible" search={next} className={btnClass("outline", "ml-auto px-4")}>
              {l("Next", "Susunod")} <ChevronRight className="size-5" aria-hidden />
            </Link>
          )}
        </div>
      </article>

      <VerseActions sel={sel} />
    </main>
  );
}
