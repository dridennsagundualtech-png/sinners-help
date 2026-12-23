import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { NotebookPen, Trash2 } from "@/components/icons";
import { useState, type ReactNode } from "react";
import { IconBtn, Page, btnClass } from "@/components/app-ui";
import { NoteEditor, deleteNote } from "@/components/verse-actions";
import { openAt, runLabel, usePassage, verseRuns } from "@/data/bible";
import { spanOf } from "@/lib/counsel/retrieve";
import { HL_BG, useBookmarks, useHighlights, useNotes, type HlColor } from "@/lib/bible-store";
import { useCounselHistory } from "@/lib/counsel/history";
import { deleteWithUndo } from "@/lib/undo";
import { LOCALE, t } from "@/lib/lang";

const KINDS = ["notes", "highlights", "bookmarks", "counsel"] as const;
type Kind = (typeof KINDS)[number];

const LABEL: Record<Kind, string> = {
  notes: t("Notes", "Tala"),
  highlights: t("Highlights", "Highlight"),
  bookmarks: t("Bookmarks", "Bookmark"),
  counsel: t("Counsel", "Payo"),
};

const EMPTY: Record<Kind, string> = {
  notes: t(
    "No notes yet. Tap a verse in the Bible or the Mass readings, then Note.",
    "Wala pang tala. Pindutin ang isang talata sa Bibliya o sa mga pagbasa sa Misa, saka ang Tala.",
  ),
  highlights: t(
    "No highlights yet. Tap one or more verses in the Bible or the Mass readings, then a color.",
    "Wala pang highlight. Pindutin ang isa o higit pang talata sa Bibliya o sa mga pagbasa sa Misa, saka ang isang kulay.",
  ),
  bookmarks: t(
    "No bookmarks yet. Tap a verse in the Bible or the Mass readings, then Bookmark.",
    "Wala pang bookmark. Pindutin ang isang talata sa Bibliya o sa mga pagbasa sa Misa, saka ang I-bookmark.",
  ),
  counsel: t(
    "No saved counsel yet. In Ask Scripture, tap Save this counsel.",
    "Wala pang naka-save na payo. Sa Magtanong sa Kasulatan, pindutin ang I-save.",
  ),
};

export const Route = createFileRoute("/more/saved")({
  validateSearch: (s: Record<string, unknown>): { show?: Kind; by?: "bible" } => ({
    ...(KINDS.includes(s["show"] as Kind) ? { show: s["show"] as Kind } : {}),
    ...(s["by"] === "bible" ? { by: "bible" } : {}),
  }),
  component: SavedPage,
});

interface Entry {
  /** Verses next to each other, shown as one passage. */
  run: string[];
  color?: HlColor;
  note?: string;
}

function SavedPage() {
  const { show, by } = Route.useSearch();
  const navigate = useNavigate();
  const [hl] = useHighlights();
  const [marks] = useBookmarks();
  const [notes] = useNotes();
  const [history] = useCounselHistory();
  const counsel = history.filter((h) => h.saved);

  const entries: Record<Exclude<Kind, "counsel">, Entry[]> = {
    notes: verseRuns(Object.keys(notes))
      .flat()
      .map((k) => ({ run: [k], note: notes[k]! })),
    // Verses of one passage highlighted in the same color are one entry.
    highlights: verseRuns(Object.keys(hl)).flatMap((run) => {
      const out: Entry[] = [];
      for (const k of run) {
        const last = out[out.length - 1];
        if (last?.color === hl[k]) last!.run.push(k);
        else out.push({ run: [k], color: hl[k]! });
      }
      return out;
    }),
    bookmarks: verseRuns(marks).map((run) => ({ run })),
  };
  const count: Record<Kind, number> = {
    notes: entries.notes.length,
    highlights: entries.highlights.length,
    bookmarks: entries.bookmarks.length,
    counsel: counsel.length,
  };
  const kind = show ?? KINDS.find((k) => count[k] > 0) ?? "notes";
  const go = (search: { show?: Kind; by?: "bible" }) =>
    void navigate({ to: "/more/saved", search, replace: true, resetScroll: false });

  // Stored in the order they were made, so the newest are last.
  const madeAt = new Map(
    (kind === "notes" ? Object.keys(notes) : kind === "highlights" ? Object.keys(hl) : marks).map(
      (k, i) => [k, i],
    ),
  );
  const newest = (e: Entry) => Math.max(...e.run.map((k) => madeAt.get(k) ?? 0));
  const list = kind === "counsel" ? [] : [...entries[kind]];
  if (by !== "bible") list.sort((a, b) => newest(b) - newest(a));

  return (
    <Page
      back={{ to: "/more", label: t("More", "Iba pa") }}
      title={t("Saved verses", "Mga naka-save na talata")}
    >
      <div role="tablist" className="four-choices">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === kind}
            onClick={() => go({ show: k, ...(by ? { by } : {}) })}
            className={`min-h-13 rounded-2xl px-1 py-1 text-small leading-tight ${k === kind ? "bg-foreground text-background" : "bg-secondary"}`}
          >
            <span className="block font-semibold">{LABEL[k]}</span>
            {count[k]}
          </button>
        ))}
      </div>

      {count[kind] === 0 && (
        <div className="mt-8 text-center">
          <p className="text-muted-foreground">{EMPTY[kind]}</p>
          <Link
            to={kind === "counsel" ? "/counsel" : "/bible"}
            className={btnClass("outline", "mt-4")}
          >
            {kind === "counsel"
              ? t("Ask Scripture", "Magtanong sa Kasulatan")
              : t("Open the Bible", "Buksan ang Bibliya")}
          </Link>
        </div>
      )}

      {list.length > 1 && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => go({ show: kind, ...(by === "bible" ? {} : { by: "bible" }) })}
            className="min-h-11 text-small text-muted-foreground underline underline-offset-4"
          >
            {by === "bible"
              ? t("In Bible order. Show newest first", "Ayon sa Bibliya. Ipakita ang pinakabago")
              : t("Newest first. Show in Bible order", "Pinakabago muna. Ipakita ayon sa Bibliya")}
          </button>
        </div>
      )}
      {list.length > 0 && (
        <ul className={`divide-y border-y ${list.length > 1 ? "" : "mt-5"}`}>
          {list.map((e) => (
            <Item key={`${kind}-${e.run[0]}`} kind={kind} entry={e} />
          ))}
        </ul>
      )}

      {kind === "counsel" && counsel.length > 0 && (
        <ul className="mt-5 divide-y border-y">
          {counsel.map((h) => (
            <li key={h.id}>
              <Link to="/counsel" search={{ id: h.id }} className="block py-3">
                <p className="font-serif text-lead leading-snug">“{h.question}”</p>
                <p className="text-small text-muted-foreground">
                  {new Date(h.at).toLocaleDateString(LOCALE, { dateStyle: "medium" })} ·{" "}
                  {h.passages.length} {t(h.passages.length === 1 ? "passage" : "passages", "sipi")}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

const STORE = {
  notes: { key: "sc.notes", gone: "" },
  highlights: {
    key: "sc.highlights",
    gone: t("Highlight removed", "Naalis ang highlight"),
  },
  bookmarks: { key: "sc.bookmarks", gone: t("Bookmark removed", "Naalis ang bookmark") },
};

function Item({ kind, entry }: { kind: Kind; entry: Entry }) {
  const { run, color, note } = entry;
  const [editing, setEditing] = useState(false);
  const label = runLabel(run);
  const remove = () => {
    if (kind === "counsel") return;
    if (kind === "notes") deleteNote(run[0]!);
    else deleteWithUndo(STORE[kind].key, (k) => run.includes(k), STORE[kind].gone);
  };
  return (
    <li className="py-3">
      <div className="flex items-start gap-1">
        <Link to="/bible" search={openAt(run)} className="min-w-0 flex-1">
          <p className="font-semibold text-primary">{label}</p>
          <p className="line-clamp-6 font-serif text-lead leading-snug">
            <Verses run={run} className={color ? HL_BG[color] : ""} />
          </p>
        </Link>
        {note !== undefined && (
          <IconBtn
            label={t(`Edit the note on ${label}`, `I-edit ang tala sa ${label}`)}
            onClick={() => setEditing(!editing)}
          >
            <NotebookPen className="size-5" aria-hidden />
          </IconBtn>
        )}
        <IconBtn
          label={t(`Remove ${label}`, `Alisin ang ${label}`)}
          onClick={remove}
          className="-mr-2"
        >
          <Trash2 className="size-5" aria-hidden />
        </IconBtn>
      </div>
      {editing ? (
        <div className="mt-2">
          <NoteEditor vkey={run[0]!} onDone={() => setEditing(false)} />
        </div>
      ) : (
        note && <p className="mt-2 whitespace-pre-line rounded-lg bg-secondary p-3">{note}</p>
      )}
    </li>
  );
}

function Verses({ run, className }: { run: string[]; className: string }): ReactNode {
  const { book, ch, v, to } = openAt(run);
  const verses = usePassage([spanOf(`${book}.${ch}.${v}${to ? `-${to}` : ""}`)]);
  return <span className={className}>{verses ? verses.map((x) => x.text).join(" ") : "…"}</span>;
}
