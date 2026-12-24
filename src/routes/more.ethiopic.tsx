/**
 * The Ethiopian canon as a reference reader (src/data/ethiopic.ts). Reached only from the More
 * page and Settings. Kept apart from the Catholic Bible: no highlights, bookmarks, notes, search
 * or listening here, and nothing in it is used by the Mass, the Rosary or Ask Scripture.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown, ChevronLeft, ChevronRight } from "@/components/icons";
import { useState } from "react";
import { List, Page, Section, btnClass } from "@/components/app-ui";
import {
  ETHIOPIC_NAME,
  cleanVerse,
  hebrewPsalm,
  useEthiopicChapter,
  useEthiopicIndex,
  type EthiopicBook,
  type EthiopicIndex,
} from "@/data/ethiopic";
import { t } from "@/lib/lang";

interface EthiopicSearch {
  book?: string;
  ch?: number;
}

export const Route = createFileRoute("/more/ethiopic")({
  validateSearch: (s: Record<string, unknown>): EthiopicSearch => {
    const out: EthiopicSearch = {};
    if (typeof s["book"] === "string") out.book = s["book"];
    const ch = Number(s["ch"]);
    if (ch > 0) out.ch = ch;
    return out;
  },
  component: EthiopicPage,
});

function EthiopicPage() {
  const { book, ch } = Route.useSearch();
  const index = useEthiopicIndex();
  const b = index?.books.find((x) => x.id === book);
  if (index && b && ch && ch <= b.chapters) return <Reader index={index} book={b} ch={ch} />;
  return <Library index={index} />;
}

function ExtraBadge() {
  return (
    <span className="ml-2 inline-block rounded-full border border-rubric px-2 py-0.5 align-middle font-sans text-tab font-semibold uppercase tracking-wide text-rubric">
      {t("Extra-canonical", "Labas sa kanon")}
    </span>
  );
}

function Library({ index }: { index: EthiopicIndex | null | undefined }) {
  const [open, setOpen] = useState<string | null>(null);
  const shared = index?.books.filter((b) => b.group === "shared") ?? [];
  const extra = index?.books.filter((b) => b.group === "extra") ?? [];

  const bookList = (list: EthiopicBook[]) => (
    <List>
      {list.map((b) => (
        <div key={b.id}>
          <button
            type="button"
            onClick={() => setOpen(open === b.id ? null : b.id)}
            aria-expanded={open === b.id}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
          >
            <span className="min-w-0">
              <span className="font-serif text-lead font-medium">{b.name}</span>
              {b.group === "extra" && <ExtraBadge />}
              {b.note && (
                <span className="mt-0.5 block text-small text-muted-foreground">{b.note}</span>
              )}
            </span>
            <ChevronDown
              className={`size-5 shrink-0 text-muted-foreground transition-transform ${open === b.id ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {open === b.id && (
            <div className="px-4">
              <ChapterGrid book={b} />
            </div>
          )}
        </div>
      ))}
    </List>
  );

  return (
    <Page
      back={{ to: "/more", label: t("More", "Iba pa") }}
      title={t("Ethiopian canon", "Kanon ng Etiopia")}
      subtitle={ETHIOPIC_NAME}
    >
      <section className="card-surface p-5 leading-relaxed">
        <p>
          {t(
            "The Ethiopian Orthodox Tewahedo Church reads a larger Bible than the Catholic Church. This is a reference library of the books that have a free English text. It is for study only: it is never used for the Mass readings, the Rosary, Bible search or Ask Scripture.",
            "Mas malaki ang Bibliyang binabasa ng Simbahang Ortodoksong Tewahedo ng Etiopia kaysa sa Simbahang Katoliko. Ito ay sangguniang aklatan ng mga aklat na may libreng tekstong Ingles. Para sa pag-aaral lamang: hindi ito kailanman ginagamit sa mga pagbasa sa Misa, Rosaryo, paghahanap sa Bibliya o Magtanong sa Kasulatan.",
          )}
        </p>
        <p className="mt-3 text-muted-foreground">
          {t(
            "Books marked Extra-canonical are not part of the Catholic Bible.",
            "Ang mga aklat na may markang Labas sa kanon ay hindi bahagi ng Bibliyang Katoliko.",
          )}
        </p>
      </section>

      {index === undefined && (
        <p className="mt-8 text-center text-muted-foreground">{t("Opening…", "Binubuksan…")}</p>
      )}
      {index === null && (
        <p className="mt-8 text-center text-muted-foreground">
          {t("The library couldn't be opened.", "Hindi mabuksan ang aklatan.")}
        </p>
      )}

      {index && (
        <>
          <Section title={t("Ethiopian canon only", "Sa kanon ng Etiopia lamang")}>
            {bookList(extra)}
          </Section>

          <Section title={t("Shared with the Catholic Bible", "Kapareho ng Bibliyang Katoliko")}>
            <p className="mb-3 text-small text-muted-foreground">
              {t(
                "The Old Testament, from the Greek Septuagint (Brenton). Wording and numbering can differ from your Catholic Bible.",
                "Ang Lumang Tipan, mula sa Griyegong Septuagint (Brenton). Maaaring iba ang pananalita at bilang kaysa sa iyong Bibliyang Katoliko.",
              )}
            </p>
            {bookList(shared)}
          </Section>

          <Section title={t("New Testament", "Bagong Tipan")}>
            <Link to="/bible" className="card-surface block p-4">
              <span className="block">
                {t(
                  "The Ethiopian New Testament has the same 27 books as the Catholic Bible. Read them in your Catholic translation.",
                  "Ang Bagong Tipan ng Etiopia ay may parehong 27 aklat ng Bibliyang Katoliko. Basahin ang mga ito sa iyong saling Katoliko.",
                )}
              </span>
              <span className="mt-2 flex items-center gap-1 font-semibold text-primary">
                {t("Open the Holy Bible", "Buksan ang Banal na Bibliya")}
                <ChevronRight className="size-5" aria-hidden />
              </span>
            </Link>
          </Section>

          {index.unavailable.length > 0 && (
            <Section title={t("Not included", "Hindi kasama")}>
              <p className="mb-3 text-small text-muted-foreground">
                {t(
                  "These books belong to the Ethiopian canon, but no English text could be included that is free to share.",
                  "Bahagi ng kanon ng Etiopia ang mga aklat na ito, ngunit walang tekstong Ingles na malayang maibabahagi.",
                )}
              </p>
              <ul className="card-surface divide-y">
                {index.unavailable.map((u) => (
                  <li key={u.name} className="px-4 py-3">
                    <span className="font-medium">{u.name}</span>
                    <span className="block text-small text-muted-foreground">
                      {u.group === "broader"
                        ? t("Broader canon", "Mas malawak na kanon")
                        : t("Extra-canonical", "Labas sa kanon")}
                      {" · "}
                      {u.why}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={t("Sources", "Mga pinagmulan")}>
            <ul className="space-y-2 text-small text-muted-foreground">
              {[...new Set(index.books.map((b) => b.source))]
                .map((k) => index.sources[k] ?? k)
                .map((s) => (
                  <li key={s}>{s}</li>
                ))}
            </ul>
          </Section>
        </>
      )}
    </Page>
  );
}

function ChapterGrid({ book, current }: { book: EthiopicBook; current?: number }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(max(2.7rem,44px),1fr))] gap-2 pb-4">
      {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => (
        <Link
          key={c}
          to="/more/ethiopic"
          search={{ book: book.id, ch: c }}
          className={`flex min-h-12 items-center justify-center rounded-lg font-medium ${c === current ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
        >
          {c}
        </Link>
      ))}
    </div>
  );
}

function Reader({ index, book, ch }: { index: EthiopicIndex; book: EthiopicBook; ch: number }) {
  const verses = useEthiopicChapter(book.id, ch);
  const [picker, setPicker] = useState(false);
  const at = index.books.indexOf(book);
  const before = index.books[at - 1];
  const after = index.books[at + 1];
  const prev =
    ch > 1 ? { book: book.id, ch: ch - 1 } : before && { book: before.id, ch: before.chapters };
  const next =
    ch < book.chapters ? { book: book.id, ch: ch + 1 } : after && { book: after.id, ch: 1 };

  return (
    <Page
      back={{ to: "/more/ethiopic", label: t("Ethiopian canon", "Kanon ng Etiopia") }}
      title={
        <>
          {book.name} <span className="text-rubric">{ch}</span>
        </>
      }
      subtitle={
        <>
          {book.group === "extra" && (
            <span className="mb-2 block">
              <ExtraBadge />
            </span>
          )}
          <span className="block text-small">{ETHIOPIC_NAME}</span>
          {book.id === "PSA" && hebrewPsalm(ch) !== String(ch) && (
            <span className="block text-small">
              {t(
                `Greek numbering · Psalm ${hebrewPsalm(ch)} in the app's Holy Bible`,
                `Griyegong bilang · Salmo ${hebrewPsalm(ch)} sa Banal na Bibliya ng app`,
              )}
            </span>
          )}
        </>
      }
    >
      {book.chapters > 1 && (
        <button
          type="button"
          onClick={() => setPicker(!picker)}
          aria-expanded={picker}
          className={btnClass("outline", "mb-4 px-4")}
        >
          {t("Chapters", "Mga kabanata")}
          <ChevronDown
            className={`size-5 transition-transform ${picker ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      )}
      {picker && <ChapterGrid book={book} current={ch} />}

      {verses === undefined && (
        <p className="mt-6 text-center text-muted-foreground">{t("Opening…", "Binubuksan…")}</p>
      )}
      {(verses === null || (verses && !verses.some(Boolean))) && (
        <p className="mt-6 text-center text-muted-foreground">
          {t("This chapter couldn't be opened.", "Hindi mabuksan ang kabanatang ito.")}
        </p>
      )}
      {verses && (
        <div className="scripture">
          {verses.map((v, i) =>
            v ? (
              <span key={i + 1}>
                <sup className="mr-1 font-sans text-[0.62em] font-semibold text-rubric">
                  {i + 1}
                </sup>
                {cleanVerse(v)}{" "}
              </span>
            ) : null,
          )}
        </div>
      )}

      <div className="mt-10 flex flex-wrap justify-between gap-3">
        {prev ? (
          <Link to="/more/ethiopic" search={prev} className={btnClass("outline", "px-4")}>
            <ChevronLeft className="size-5" aria-hidden /> {t("Previous", "Nakaraan")}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to="/more/ethiopic" search={next} className={btnClass("outline", "ml-auto px-4")}>
            {t("Next", "Susunod")} <ChevronRight className="size-5" aria-hidden />
          </Link>
        )}
      </div>
      <p className="mt-8 text-small text-muted-foreground">
        {index.sources[book.source] ?? book.source}
      </p>
    </Page>
  );
}
