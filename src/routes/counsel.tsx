import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Phone,
  Square,
  Trash2,
} from "@/components/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, IconBtn, List, Page, Section } from "@/components/app-ui";
import { PassageView, spanLabel } from "@/components/counsel-parts";
import { VerseActions, useVersePicks } from "@/components/verse-actions";
import { COUNSEL_TOPICS } from "@/data/counsel-topics";
import type { MysterySetId } from "@/data/rosary";
import { warmUpEncoder } from "@/lib/counsel/embedder";
import { warmUpKeywords } from "@/lib/counsel/keyword";
import { detectCrisis, relatedFor, retrieve, spanOf, type Passage } from "@/lib/counsel/retrieve";
import { useNativeAi } from "@/lib/counsel/native-ai";
import { startWriting, stopWriting, useWriting } from "@/lib/counsel/writing";
import { versePractices, type PracticeSuggestion } from "@/lib/counsel/practices";
import {
  CRISIS_HELP,
  counselActions,
  notesReflection,
  counselText,
  type CounselAction,
} from "@/lib/counsel/compose";
import {
  COUNSEL_KEY,
  putCounsel,
  useCounselHistory,
  useCounselPrefs,
  type CounselEntry,
} from "@/lib/counsel/history";
import {
  aiSupported,
  checkModel,
  reflectionContext,
  referencesIn,
  refOfKey,
  refSegments,
  useAiStatus,
  type WrittenRef,
} from "@/lib/counsel/llm";
import { chooseMysteries } from "@/lib/rosary-store";
import { useStartAt } from "@/lib/start-at";
import { readLocal } from "@/lib/storage";
import { toast } from "@/lib/toast";
import { deleteWithUndo } from "@/lib/undo";
import { LOCALE, TL, t } from "@/lib/lang";

export const Route = createFileRoute("/counsel")({
  validateSearch: (s: Record<string, unknown>): { q?: string; id?: string } => {
    const out: { q?: string; id?: string } = {};
    if (typeof s["q"] === "string" && s["q"].trim()) out.q = s["q"].slice(0, 500);
    if (typeof s["id"] === "string") out.id = s["id"];
    return out;
  },
  component: CounselPage,
});

const EXAMPLES_EN = [
  "I'm struggling with the sin of lust",
  "I can't forgive someone who hurt me",
  "I'm anxious about the future",
  "I feel alone and far from God",
  "My prayer feels dry and empty",
  "I lost someone I love",
  "I feel guilty about my past",
  "I get angry too easily",
];
const EXAMPLES_TL = [
  "Lagi akong natutukso sa kahalayan",
  "Hindi ko mapatawad ang nanakit sa akin",
  "Nag-aalala ako sa kinabukasan",
  "Pakiramdam ko nag-iisa ako at malayo sa Diyos",
  "Tuyo at walang gana ang aking pagdarasal",
  "Namatay ang mahal ko sa buhay",
  "Nahihiya ako sa mga nagawa ko noon",
  "Madali akong magalit",
];

interface Current {
  entry: CounselEntry;
  passages: Passage[];
  /** Just asked: the page goes to the answer. */
  fresh?: boolean;
}

/** The last answer and what was being typed, kept while the app is open (never stored). */
let lastAnswer: Current | null = null;
let draft = "";

function answerOf(id: string | undefined): Current | null {
  if (!id) return null;
  if (lastAnswer?.entry.id === id) return lastAnswer;
  const entry = readLocal<CounselEntry[]>(COUNSEL_KEY, []).find((h) => h.id === id);
  if (!entry) return null;
  return {
    entry,
    passages: entry.passages.map((key) => ({ key, span: spanOf(key), score: 0, sources: [] })),
  };
}

function CounselPage() {
  const { q, id } = Route.useSearch();
  const navigate = useNavigate();
  const [text, setText] = useState(q ?? draft);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<Current | null>(() => answerOf(id));
  const ran = useRef<string | null>(null);
  const type = (value: string) => {
    draft = value;
    setText(value);
  };

  useEffect(() => {
    warmUpEncoder();
    warmUpKeywords();
    void checkModel();
  }, []);

  const ask = async (question: string) => {
    const qn = question.trim();
    if (!qn || busy) return;
    setBusy(true);
    try {
      const r = await retrieve(qn);
      const entry: CounselEntry = {
        id: String(Date.now()),
        at: new Date().toISOString(),
        question: qn,
        topicIds: r.topics.map((x) => x.topic.id),
        passages: r.passages.map((p) => p.key),
      };
      putCounsel(entry);
      lastAnswer = { entry, passages: r.passages };
      setCurrent({ ...lastAnswer, fresh: true });
      type("");
      void navigate({ to: "/counsel", search: { id: entry.id }, replace: true });
    } finally {
      setBusy(false);
    }
  };

  // Open a saved conversation, or run a question passed from Bible search.
  useEffect(() => {
    if (id) {
      if (current?.entry.id !== id) setCurrent(answerOf(id));
    } else if (q && ran.current !== q) {
      ran.current = q;
      void ask(q);
    } else if (!q) setCurrent(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, q]);

  const examples = TL ? EXAMPLES_TL : EXAMPLES_EN;

  return (
    <Page
      back={{ label: t("Back", "Bumalik") }}
      title={t("Ask Scripture", "Magtanong sa Kasulatan")}
      subtitle={t(
        "Tell what you are going through, in your own words. Everything stays on this phone.",
        "Isulat ang pinagdadaanan mo, sa sarili mong salita. Mananatili ang lahat sa teleponong ito.",
      )}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <textarea
          value={text}
          onChange={(e) => type(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder={t(
            "For example: I keep losing my temper with my family",
            "Halimbawa: Lagi akong nagagalit sa pamilya ko",
          )}
          className="w-full rounded-xl border border-control bg-card p-4 font-serif text-lead leading-snug"
          aria-label={t("What are you going through?", "Ano ang pinagdadaanan mo?")}
        />
        <Btn type="submit" className="mt-3 w-full" disabled={busy || !text.trim()}>
          {busy
            ? t("Searching the Scriptures…", "Naghahanap sa Kasulatan…")
            : t("Ask", "Magtanong")}
        </Btn>
        {TL && (
          <p className="mt-2 text-small text-muted-foreground">
            Puwede kang magtanong sa Tagalog o Taglish. Nasa Ingles ang mga talata ng Bibliya.
          </p>
        )}
      </form>

      {!current && (
        <section className="mt-7">
          <h2 className="rubric">{t("Some things people ask", "Ilang madalas itanong")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void ask(ex)}
                disabled={busy}
                className="min-h-11 rounded-full bg-secondary px-4 py-2 text-left text-small"
              >
                {ex}
              </button>
            ))}
          </div>
        </section>
      )}

      {current && <Answer key={current.entry.id} current={current} />}

      <HistoryList activeId={current?.entry.id} />
    </Page>
  );
}

function CrisisCard() {
  return (
    <section className="mt-6 rounded-xl border-2 border-rubric bg-card p-5" role="alert">
      <h2 className="font-serif text-heading font-semibold">{CRISIS_HELP.title()}</h2>
      <p className="mt-2">{CRISIS_HELP.body()}</p>
      <ul className="mt-3 space-y-2">
        {CRISIS_HELP.lines().map((l) => (
          <li key={l.number}>
            <a
              href={`tel:${l.number.replace(/\s/g, "")}`}
              className="flex min-h-12 items-center gap-3 rounded-xl bg-secondary px-4"
            >
              <Phone className="size-5 text-rubric" aria-hidden />
              <span className="flex-1">{l.label}</span>
              <span className="font-semibold">{l.number}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-muted-foreground">{CRISIS_HELP.elsewhere()}</p>
    </section>
  );
}

function Answer({ current }: { current: Current }) {
  const navigate = useNavigate();
  const { entry, passages } = current;
  const topics = useMemo(
    () => entry.topicIds.map((tid) => COUNSEL_TOPICS.find((x) => x.id === tid)).filter((x) => !!x),
    [entry.topicIds],
  );
  const [actions, setActions] = useState<PracticeSuggestion[]>(() =>
    counselActions(topics).map((a) => ({ ...a, why: "" })),
  );
  useEffect(() => {
    let live = true;
    void reflectionContext(passages.map((p) => p.key)).then((ctx) => {
      if (live) setActions(versePractices(ctx, topics));
    });
    return () => {
      live = false;
    };
  }, [passages, topics]);
  const crisis = detectCrisis(entry.question);
  const [cprefs] = useCounselPrefs();
  const aiReady = useAiReady();
  // Prepared answers can be turned off in Settings, but are still shown while no AI is downloaded.
  const prepared = cprefs.prepared || !aiReady;
  const sel = useVersePicks();
  const [deeper, setDeeper] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const [history] = useCounselHistory();
  const saved = history.find((h) => h.id === entry.id)?.saved ?? false;

  const go = (a: CounselAction) => {
    if (a.to.startsWith("rosary:")) {
      const set = a.to.slice(7) as MysterySetId;
      const praying = chooseMysteries(set);
      void navigate({ to: "/rosary" });
      if (praying && praying !== set)
        toast(
          t(
            "Your Rosary is where you left it. Start over there to choose other mysteries.",
            "Nasa iniwan mong puwesto ang iyong Rosaryo. Magsimula muli roon para pumili ng ibang misteryo.",
          ),
        );
    } else window.location.hash = `#${a.to}`;
  };

  // Opens at the answer; coming back from a verse returns to where you were in it.
  const top = useRef<HTMLElement>(null);
  useStartAt(true, entry.id, () => top.current?.scrollIntoView({ block: "start" }), current.fresh);

  const reflection = useReflection(current, prepared);

  return (
    <article ref={top} className="mt-8 scroll-mt-4">
      <p className="font-serif text-heading italic leading-snug">“{entry.question}”</p>
      <p className="mt-1 text-small text-muted-foreground">
        {new Date(entry.at).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" })}
      </p>

      {crisis && <CrisisCard />}

      <section className="card-surface mt-5 p-5">
        {prepared && topics.length > 0 && (
          <h2 className="rubric">
            {topics.map((x) => (TL ? x.title.tl : x.title.en)).join(" · ")}
          </h2>
        )}
        {prepared && <p className="mt-1">{counselText(topics)}</p>}
        <Reflection {...reflection} />
      </section>

      <h2 className="mt-8 font-serif text-heading font-semibold">
        {t("What Scripture says", "Ang sinasabi ng Kasulatan")}
      </h2>
      <div className="mt-2 space-y-5">
        {passages.map((p) => (
          <PassageView key={p.key} span={p.span} sel={sel} />
        ))}
      </div>

      {/* A reflection lists its own verses right under it. */}
      {referencesIn(reflection.text).length === 0 && (
        <section className="mt-6 border-t pt-4">
          <h2 className="rubric">{t("Verses used", "Mga talatang ginamit")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {passages.map((p) => (
              <Link
                key={p.key}
                to="/bible"
                search={{
                  book: p.span[0],
                  ch: p.span[1],
                  v: p.span[2],
                  ...(p.span[4] > p.span[2] ? { to: p.span[4] } : {}),
                }}
                className="inline-flex min-h-11 items-center rounded-full bg-secondary px-3 font-medium"
              >
                {spanLabel(p.span)}
              </Link>
            ))}
          </div>
        </section>
      )}

      {actions.length > 0 && (
        <section className="mt-7">
          <h2 className="font-serif text-heading font-semibold">
            {t("Take it to prayer", "Dalhin sa panalangin")}
          </h2>
          <List className="mt-3">
            {actions.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => go(a)}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span>
                  <span className="block font-semibold">{a.label}</span>
                  {a.why && <span className="block text-small text-muted-foreground">{a.why}</span>}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            ))}
          </List>
        </section>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <Btn
          variant="outline"
          onClick={() =>
            putCounsel({
              ...entry,
              ...(reflection.kind === "ai" && !reflection.busy && reflection.text
                ? { reflection: reflection.text }
                : {}),
              ...history.find((h) => h.id === entry.id),
              saved: !saved,
            })
          }
          aria-pressed={saved}
        >
          <Bookmark className={`size-5 ${saved ? "fill-current" : ""}`} aria-hidden />
          {saved ? t("Saved", "Naka-save") : t("Save this counsel", "I-save")}
        </Btn>
        <Btn
          variant="quiet"
          onClick={() => {
            setOpen(!open);
            if (!deeper) void relatedFor(passages, 6).then(setDeeper);
          }}
          aria-expanded={open}
        >
          {t("Go deeper", "Lumalim pa")}
          <ChevronDown
            className={`size-5 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </Btn>
      </div>

      {open && (
        <section className="mt-4">
          <p className="text-small text-muted-foreground">
            {t(
              "Related passages (OpenBible.info cross-references).",
              "Kaugnay na mga sipi (cross-references ng OpenBible.info).",
            )}
          </p>
          <ul className="mt-2 divide-y border-y">
            {deeper === null && <li className="py-3 text-muted-foreground">…</li>}
            {deeper?.length === 0 && (
              <li className="py-3 text-muted-foreground">{t("None found.", "Walang nahanap.")}</li>
            )}
            {deeper?.map((k) => (
              <li key={k} className="py-2">
                <PassageView span={spanOf(k)} compact />
              </li>
            ))}
          </ul>
        </section>
      )}

      <VerseActions sel={sel} />
    </article>
  );
}

/** A verse reference in a reflection, as a link that opens the Bible at that passage. */
function RefLink({ at, children }: { at: WrittenRef; children: React.ReactNode }) {
  return (
    <Link
      to="/bible"
      search={{ book: at.book, ch: at.ch, v: at.v, ...(at.to > at.v ? { to: at.to } : {}) }}
      className="font-semibold text-primary underline decoration-primary/40 underline-offset-4"
    >
      {children}
    </Link>
  );
}

/** The reflection's text with each verse reference tappable. */
function RefText({ text }: { text: string }) {
  return (
    <>
      {refSegments(text).map((seg, i) =>
        "ref" in seg ? (
          <RefLink key={i} at={seg.ref}>
            {seg.text}
          </RefLink>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

/** The exact verses a reflection used, right under it, each opening the Bible reader. */
function VersesUsed({ text }: { text: string }) {
  const refs = referencesIn(text).filter(
    (r, i, all) => all.findIndex((x) => x.book === r.book && x.ch === r.ch && x.v === r.v) === i,
  );
  if (!refs.length) return null;
  return (
    <div className="mt-3">
      <p className="text-small font-semibold text-muted-foreground">
        {t("Verses in this reflection", "Mga talata sa pagninilay na ito")}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {refs.map((r) => (
          <Link
            key={`${r.book}.${r.ch}.${r.v}`}
            to="/bible"
            search={{ book: r.book, ch: r.ch, v: r.v, ...(r.to > r.v ? { to: r.to } : {}) }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 font-medium text-primary"
          >
            <BookOpen className="size-4" aria-hidden />
            {refOfKey(`${r.book}.${r.ch}.${r.to > r.v ? `${r.v}-${r.to}` : r.v}`)}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Whether an offline AI can write: the larger one from Settings when turned on, or the small one. */
function useAiReady(): boolean {
  const status = useAiStatus();
  const nat = useNativeAi();
  return (nat.prefs.enabled && nat.status.kind === "ready") || status.kind === "ready";
}

interface ReflectionState {
  /** Checked notes written beforehand, or the AI on this phone. */
  kind: "notes" | "ai";
  text: string;
  busy: boolean;
  note?: string | undefined;
  /** The larger AI writes. */
  big: boolean;
  /** An AI is downloaded. */
  ready: boolean;
  write: () => void;
}

function useReflection(current: Current, prepared: boolean): ReflectionState {
  const { entry } = current;
  const status = useAiStatus();
  const nat = useNativeAi();
  const [prefs] = useCounselPrefs();
  const [history] = useCounselHistory();
  const kept = history.find((h) => h.id === entry.id)?.reflection;
  const writing = useWriting(entry.id);
  // The larger AI from Settings, when turned on and downloaded; else the small one.
  const big = nat.prefs.enabled && nat.status.kind === "ready";
  const ready = big || status.kind === "ready";
  const notes = useMemo(
    () => (prepared ? notesReflection(entry.topicIds, entry.passages) : null),
    [entry, prepared],
  );
  const write = () => startWriting(entry, big);
  const begin = !notes && !kept && !writing && ready && prefs.autoReflect;
  useEffect(() => {
    if (begin) write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begin]);
  if (notes) return { kind: "notes", text: notes, busy: false, big, ready, write };
  return {
    kind: "ai",
    text: writing?.busy ? writing.text : (kept ?? writing?.text ?? ""),
    busy: writing?.busy ?? false,
    note: writing?.note,
    big,
    ready,
    write,
  };
}

function Reflection({ kind, text, busy, note, big, ready, write }: ReflectionState) {
  const status = useAiStatus();
  if (kind === "ai" && !aiSupported() && !big) return null;
  return (
    <div className="mt-4 border-t pt-4">
      {(text || busy) && (
        <>
          <h3 className="rubric">
            {t("Reflection", "Pagninilay")}
            {TL ? " (sa Ingles)" : ""}
          </h3>
          {busy && !text && (
            <p className="mt-1 text-muted-foreground">
              {t(
                "Reading the verses and your question… on a phone this takes about a minute, longer the first time. You can open the verses meanwhile.",
                "Binabasa ang mga talata at ang iyong tanong… sa telepono, mga isang minuto ito, mas matagal sa unang beses. Maaari mong buksan ang mga talata habang naghihintay.",
              )}
            </p>
          )}
          <p
            className="mt-1 font-serif text-lead leading-relaxed"
            aria-live={kind === "ai" ? "polite" : undefined}
          >
            <RefText text={text} />
            {busy && (
              <span
                className="ml-0.5 inline-block h-5 w-2 animate-pulse bg-primary align-middle"
                aria-hidden
              />
            )}
          </p>
          {!busy && <VersesUsed text={text} />}
          <p className="mt-2 text-small text-muted-foreground">
            {kind === "notes"
              ? t(
                  "Written beforehand for these verses and checked against them. It is not a priest or a doctor.",
                  "Isinulat nang maaga para sa mga talatang ito at sinuri laban sa mga ito. Hindi ito pari o doktor.",
                )
              : big
                ? t(
                    "Written on this phone by the larger offline AI from the verses below only. It can make mistakes: the verses are exact, the reflection may not be. It is not a priest or a doctor.",
                    "Isinulat sa teleponong ito ng mas malaking offline AI mula lamang sa mga talata sa ibaba. Maaari itong magkamali: eksakto ang mga talata, ang pagninilay ay maaaring hindi. Hindi ito pari o doktor.",
                  )
                : t(
                    "Written on this phone by a small AI from the verses below only. It can make mistakes: the verses are exact, the reflection may not be. It is not a priest or a doctor.",
                    "Isinulat sa teleponong ito ng maliit na AI mula lamang sa mga talata sa ibaba. Maaari itong magkamali: eksakto ang mga talata, ang pagninilay ay maaaring hindi. Hindi ito pari o doktor.",
                  )}
          </p>
        </>
      )}
      {busy && (
        <Btn variant="quiet" className="mt-3" onClick={stopWriting}>
          <Square className="size-4" aria-hidden /> {t("Stop", "Itigil")}
        </Btn>
      )}
      {kind === "ai" && !big && status.kind === "loading" && (
        <p className="mt-2 text-muted-foreground">
          {t(
            "Opening the AI… the first time takes a little while.",
            "Binubuksan ang AI… medyo matagal sa unang beses.",
          )}
        </p>
      )}
      {note && <p className="mt-2 text-small text-muted-foreground">{note}</p>}
      {!busy && !text && ready && (
        <Btn variant="outline" className="mt-1" onClick={write}>
          {t(
            "Write a reflection with the offline AI",
            "Sumulat ng pagninilay gamit ang offline AI",
          )}
        </Btn>
      )}
      {!busy && !text && !ready && (
        <p className="mt-1 text-small text-muted-foreground">
          {t(
            "An offline AI can write a short reflection from these verses. ",
            "Maaaring sumulat ng maikling pagninilay mula sa mga talatang ito ang offline AI. ",
          )}
          <Link to="/more/settings" className="text-primary underline underline-offset-4">
            {t("Add one in Settings", "Magdagdag sa Settings")}
          </Link>
        </p>
      )}
    </div>
  );
}

function HistoryList({ activeId }: { activeId: string | undefined }) {
  const [history] = useCounselHistory();
  const navigate = useNavigate();
  if (!history.length) return null;
  return (
    <Section title={t("Your questions", "Mga tanong mo")}>
      <ul className="divide-y border-y">
        {history.map((h) => (
          <li key={h.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void navigate({ to: "/counsel", search: { id: h.id } })}
              className={`min-h-14 flex-1 py-2 text-left ${h.id === activeId ? "text-primary" : ""}`}
            >
              <span className="line-clamp-2 font-serif text-lead leading-snug">
                {h.saved && (
                  <Bookmark
                    className="mr-1 inline size-4 fill-current text-rubric"
                    aria-label={t("Saved", "Naka-save")}
                  />
                )}
                {h.question}
              </span>
              <span className="block text-small text-muted-foreground">
                {new Date(h.at).toLocaleDateString(LOCALE, { dateStyle: "medium" })}
              </span>
            </button>
            <IconBtn
              label={t(`Delete “${h.question}”`, `Burahin ang “${h.question}”`)}
              onClick={() =>
                deleteWithUndo(
                  COUNSEL_KEY,
                  (x) => x === h.id,
                  t("Question deleted", "Nabura ang tanong"),
                )
              }
            >
              <Trash2 className="size-5" aria-hidden />
            </IconBtn>
          </li>
        ))}
      </ul>
    </Section>
  );
}
