import { Bookmark, Copy, NotebookPen, Share2, X } from "@/components/icons";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Btn } from "./app-ui";
import { refLabel, runLabel, verseRuns, versesLabel } from "@/data/bible";
import { useBackCloses } from "@/lib/back";
import { HL_BG, HL_COLORS, useBookmarks, useHighlights, useNotes } from "@/lib/bible-store";
import { copyText, shareText } from "@/lib/share";
import { toast, useBottomBar } from "@/lib/toast";
import { deleteWithUndo } from "@/lib/undo";
import { t } from "@/lib/lang";
import { Words } from "./words";

export interface PickedVerse {
  key: string;
  text: string;
}

export interface VersePicks {
  picks: PickedVerse[];
  has: (key: string) => boolean;
  /** A tap on a verse: adds it, or takes it out again. */
  tap: (verse: PickedVerse) => void;
  clear: () => void;
  /** While a note is being typed, the next tap chooses only that verse. */
  startOver: { current: boolean };
}

/** The verses chosen on a page, for <VerseActions>. */
export function useVersePicks(): VersePicks {
  const [picks, setPicks] = useState<PickedVerse[]>([]);
  const startOver = useRef(false);
  return {
    picks,
    has: (key) => picks.some((p) => p.key === key),
    tap: (verse) =>
      setPicks((all) => {
        if (all.some((p) => p.key === verse.key)) return all.filter((p) => p.key !== verse.key);
        return startOver.current ? [verse] : [...all, verse];
      }),
    clear: () => setPicks([]),
    startOver,
  };
}

function omit<T extends Record<string, unknown>>(o: T, keys: string[]): T {
  return Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as T;
}

/** “text” John 3:16-17, one paragraph for each run of verses. */
function quote(picks: PickedVerse[]): string {
  const text = new Map(picks.map((p) => [p.key, p.text]));
  return verseRuns([...text.keys()])
    .map((run) => `“${run.map((k) => text.get(k)).join(" ")}” ${runLabel(run)}`)
    .join("\n\n");
}

export const deleteNote = (key: string) =>
  deleteWithUndo("sc.notes", (k) => k === key, t("Note deleted", "Nabura ang tala"));

/**
 * Types the note of one verse. What is being typed belongs to that verse: it is saved there when
 * the editor goes away (another verse tapped, the panel closed, the app left), unless cancelled.
 */
export function NoteEditor({ vkey, onDone }: { vkey: string; onDone: () => void }) {
  const [notes, setNotes] = useNotes();
  const [draft, setDraft] = useState(notes[vkey] ?? "");
  const [before] = useState(draft);
  const typed = useRef(draft);
  const settled = useRef(false);
  const stored = useRef(notes);
  useEffect(() => {
    stored.current = notes;
  });
  /** True when this kept a new or changed note. */
  const save = useRef(() => {
    const text = typed.current.trim();
    if (text === (stored.current[vkey] ?? "")) return false;
    if (text) setNotes((n) => ({ ...n, [vkey]: text }));
    else deleteNote(vkey);
    return text !== "";
  }).current;
  useEffect(() => {
    settled.current = false;
    // The phone may close the app while it is in the background. An emptied note waits for Save.
    const onHide = () =>
      document.visibilityState === "hidden" && typed.current.trim() !== "" && save();
    document.addEventListener("visibilitychange", onHide);
    const label = refLabel(vkey);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      if (!settled.current && save())
        toast(t(`Note saved on ${label}`, `Na-save ang tala sa ${label}`));
    };
  }, [vkey, save]);
  const close = (keep: boolean) => {
    settled.current = true;
    if (keep) save();
    else if ((stored.current[vkey] ?? "") !== before)
      setNotes((n) => (before ? { ...n, [vkey]: before } : omit(n, [vkey])));
    onDone();
  };
  return (
    <div className="pb-3">
      <textarea
        value={draft}
        onChange={(e) => {
          typed.current = e.target.value;
          setDraft(e.target.value);
        }}
        rows={3}
        autoFocus
        className="w-full rounded-xl border border-control bg-background p-3"
        placeholder={t(
          "A private note, kept on this phone",
          "Pribadong tala, nasa teleponong ito lamang",
        )}
        aria-label={t(`Note on ${refLabel(vkey)}`, `Tala sa ${refLabel(vkey)}`)}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn className="flex-1" onClick={() => close(true)}>
          {t("Save note", "I-save ang tala")}
        </Btn>
        <Btn variant="outline" onClick={() => close(false)}>
          {t("Cancel", "Kanselahin")}
        </Btn>
      </div>
    </div>
  );
}

const HL_NAMES = {
  yellow: t("yellow", "dilaw"),
  green: t("green", "berde"),
  blue: t("blue", "asul"),
  rose: t("rose", "rosas"),
};

/** Bottom panel for the chosen verses: 4 highlight colors, bookmark, note, copy, share. */
export function VerseActions({ sel }: { sel: VersePicks }) {
  return sel.picks.length > 0 ? <Panel sel={sel} /> : null;
}

function Panel({ sel }: { sel: VersePicks }) {
  const { picks, clear, startOver } = sel;
  const [hl, setHl] = useHighlights();
  const [marks, setMarks] = useBookmarks();
  const [notes] = useNotes();
  const [noteOn, setNoteOn] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useBottomBar(panel);

  const keys = picks.map((p) => p.key);
  const only = keys.length === 1 ? keys[0]! : null;
  const last = keys[keys.length - 1]!;
  const editing = only !== null && noteOn === only;
  useBackCloses(true, () => (editing ? setNoteOn(null) : clear()));
  useEffect(() => {
    startOver.current = editing;
    return () => void (startOver.current = false);
  }, [editing, startOver]);

  // The verse just tapped stays in view above the panel.
  useLayoutEffect(() => {
    const verse = document.getElementById(last)?.getBoundingClientRect();
    const top = panel.current?.getBoundingClientRect().top;
    if (!verse || !top) return;
    const hidden = Math.min(verse.bottom + 16 - top, verse.top - 76);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (hidden > 0) window.scrollBy({ top: hidden, behavior: calm ? "auto" : "smooth" });
  }, [last]);

  const color = hl[keys[0]!];
  const lit = color && keys.every((k) => hl[k] === color) ? color : null;
  const marked = keys.every((k) => marks.includes(k));
  const text = quote(picks);

  return (
    <>
      {/* Room to scroll the end of the page above the panel. */}
      <div className="h-(--bottom-bar)" aria-hidden />
      <div
        ref={panel}
        role="region"
        aria-label={t("Selected verses", "Mga napiling talata")}
        className="pb-safe fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t bg-card px-4 pt-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.45)]"
      >
        <div className="mx-auto max-h-[70dvh] max-w-xl overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 pt-1.5">
              <p className="font-semibold" aria-live="polite">
                {versesLabel(keys)}
              </p>
              {only && !editing && (
                <p className="text-small leading-snug text-muted-foreground">
                  {t("Tap other verses to add them.", "Pindutin ang iba pang talata para isama.")}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={clear}
              className="-mr-2 flex size-11 shrink-0 items-center justify-center"
              aria-label={t("Close", "Isara")}
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {editing ? (
            <div className="pt-2">
              <NoteEditor key={only} vkey={only} onDone={() => setNoteOn(null)} />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 py-2">
                {HL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      setHl((h) =>
                        lit === c
                          ? omit(h, keys)
                          : { ...h, ...Object.fromEntries(keys.map((k) => [k, c])) },
                      )
                    }
                    className={`size-11 rounded-full border-2 ${HL_BG[c]} ${lit === c ? "border-foreground" : "border-border"}`}
                    aria-label={t(`Highlight ${c}`, `I-highlight: ${HL_NAMES[c]}`)}
                    aria-pressed={lit === c}
                  />
                ))}
                {keys.some((k) => hl[k]) && (
                  <button
                    type="button"
                    onClick={() => setHl((h) => omit(h, keys))}
                    className="min-h-11 px-2 text-muted-foreground"
                  >
                    {t("Clear", "Alisin")}
                  </button>
                )}
              </div>
              {only && notes[only] && <p className="mb-2 rounded-lg bg-muted p-3">{notes[only]}</p>}
              <div className="grid grid-cols-[repeat(auto-fit,minmax(4.6rem,1fr))] gap-2 pb-3">
                <Action
                  label={marked ? t("Saved", "Naka-save") : t("Bookmark", "I-bookmark")}
                  pressed={marked}
                  onClick={() =>
                    setMarks((m) =>
                      marked
                        ? m.filter((k) => !keys.includes(k))
                        : [...m, ...keys.filter((k) => !m.includes(k))],
                    )
                  }
                >
                  <Bookmark
                    className={`size-5 ${marked ? "fill-primary text-primary" : ""}`}
                    aria-hidden
                  />
                </Action>
                {only && (
                  <Action label={t("Note", "Tala")} onClick={() => setNoteOn(only)}>
                    <NotebookPen className="size-5" aria-hidden />
                  </Action>
                )}
                <Action label={t("Copy", "Kopyahin")} onClick={() => copyText(text)}>
                  <Copy className="size-5" aria-hidden />
                </Action>
                <Action label={t("Share", "Ibahagi")} onClick={() => shareText(text)}>
                  <Share2 className="size-5" aria-hidden />
                </Action>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function Action({
  label,
  onClick,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-secondary py-1 text-sm font-medium"
    >
      {children}
      {label}
    </button>
  );
}

/** One tappable verse with highlight/bookmark/note markers. */
export function VerseSpan({
  vkey,
  n,
  text,
  selected,
  flash,
  onSelect,
  rid,
  base,
}: {
  vkey: string;
  n: number;
  text: string;
  selected: boolean;
  flash?: boolean;
  onSelect: () => void;
  /** Read-along: id of the reading this verse is part of, and where it starts in its text. */
  rid?: string | undefined;
  base?: number | undefined;
}) {
  const [hl] = useHighlights();
  const [marks] = useBookmarks();
  const [notes] = useNotes();
  const color = hl[vkey];
  return (
    <span
      id={vkey}
      role="button"
      aria-pressed={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onSelect();
      }}
      className={`cursor-pointer scroll-mt-20 rounded-sm py-0.5 ${color ? HL_BG[color] : flash ? "bg-accent" : ""} ${selected ? "underline decoration-primary decoration-2 underline-offset-4" : ""}`}
    >
      <sup className={`mr-1 font-sans text-[0.62em] font-semibold ${color ? "" : "text-rubric"}`}>
        {n}
      </sup>
      {marks.includes(vkey) && (
        <Bookmark
          className={`mr-1 inline size-4 ${color ? "fill-foreground" : "fill-rubric text-rubric"}`}
          aria-label={t("Bookmarked", "Naka-bookmark")}
        />
      )}
      <Words text={text} rid={rid} base={base ?? 0} />
      {notes[vkey] && (
        <NotebookPen
          className={`ml-1 inline size-4 ${color ? "" : "text-rubric"}`}
          aria-label={t("Has note", "May tala")}
        />
      )}{" "}
    </span>
  );
}
