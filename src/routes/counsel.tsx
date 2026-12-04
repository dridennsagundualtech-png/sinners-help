import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  Download,
  Phone,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, IconBtn, List, Page, Section, Switch } from "@/components/app-ui";
import { PassageView, spanLabel } from "@/components/counsel-parts";
import { VerseActions } from "@/components/verse-actions";
import { COUNSEL_TOPICS } from "@/data/counsel-topics";
import { refLabel } from "@/data/bible";
import type { MysterySetId } from "@/data/rosary";
import { warmUpEncoder } from "@/lib/counsel/embedder";
import { warmUpKeywords } from "@/lib/counsel/keyword";
import { detectCrisis, relatedFor, retrieve, spanOf, type Passage } from "@/lib/counsel/retrieve";
import { useNativeAi, writeNativeReflection } from "@/lib/counsel/native-ai";
import {
  CRISIS_HELP,
  counselActions,
  notesReflection,
  counselText,
  type CounselAction,
} from "@/lib/counsel/compose";
import {
  clearCounsel,
  deleteCounsel,
  putCounsel,
  useCounselHistory,
  useCounselPrefs,
  type CounselEntry,
} from "@/lib/counsel/history";
import {
  AI_MODEL,
  aiSupported,
  cancelDownload,
  checkModel,
  deleteModel,
  downloadModel,
  reflectionContext,
  useAiStatus,
  writeReflection,
} from "@/lib/counsel/llm";
import { writeLocal } from "@/lib/storage";
import { dateKey } from "@/lib/liturgy";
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
  meaning: boolean;
}

function fromEntry(entry: CounselEntry): Current {
  return {
    entry,
    passages: entry.passages.map((key) => ({ key, span: spanOf(key), score: 0, sources: [] })),
    meaning: true,
  };
}

function CounselPage() {
  const { q, id } = Route.useSearch();
  const navigate = useNavigate();
  const [history] = useCounselHistory();
  const [text, setText] = useState(q ?? "");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState<Current | null>(null);
  const ran = useRef<string | null>(null);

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
      setCurrent({ entry, passages: r.passages, meaning: r.meaning });
      setText("");
      void navigate({ to: "/counsel", search: { id: entry.id }, replace: true });
    } finally {
      setBusy(false);
    }
  };

  // Open a saved conversation, or run a question passed from Bible search.
  useEffect(() => {
    if (id) {
      if (current?.entry.id === id) return;
      const e = history.find((h) => h.id === id);
      if (e) setCurrent(fromEntry(e));
      return;
    }
    if (q && ran.current !== q) {
      ran.current = q;
      void ask(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, q]);

  const examples = TL ? EXAMPLES_TL : EXAMPLES_EN;

  return (
    <Page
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
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder={t(
            "For example: I keep losing my temper with my family",
            "Halimbawa: Lagi akong nagagalit sa pamilya ko",
          )}
          className="w-full rounded-xl border border-input bg-card p-4 font-serif text-[1.2rem] leading-snug"
          aria-label={t("What are you going through?", "Ano ang pinagdadaanan mo?")}
        />
        <Btn type="submit" className="mt-3 w-full" disabled={busy || !text.trim()}>
          {busy
            ? t("Searching the Scriptures…", "Naghahanap sa Kasulatan…")
            : t("Ask", "Magtanong")}
        </Btn>
        {TL && (
          <p className="mt-2 text-[0.92rem] text-muted-foreground">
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
                className="min-h-11 rounded-full bg-secondary px-4 py-2 text-left text-[0.98rem]"
              >
                {ex}
              </button>
            ))}
          </div>
        </section>
      )}

      {current && <Answer key={current.entry.id} current={current} />}

      <HistoryList activeId={current?.entry.id} />
      <AiSettings />
    </Page>
  );
}

function CrisisCard() {
  return (
    <section className="mt-6 rounded-xl border-2 border-rubric bg-card p-5" role="alert">
      <h2 className="font-serif text-[1.45rem] font-semibold">{CRISIS_HELP.title()}</h2>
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
      <p className="mt-3 text-[0.95rem] text-muted-foreground">{CRISIS_HELP.elsewhere()}</p>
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
  const actions = counselActions(topics);
  const crisis = detectCrisis(entry.question);
  const [sel, setSel] = useState<{ key: string; text: string } | null>(null);
  const [deeper, setDeeper] = useState<string[] | null>(null);
  const [open, setOpen] = useState(false);
  const [history] = useCounselHistory();
  const saved = history.find((h) => h.id === entry.id)?.saved ?? false;

  const go = (a: CounselAction) => {
    if (a.to.startsWith("rosary:")) {
      const set = a.to.slice(7) as MysterySetId;
      writeLocal("sc.rosary", {
        set,
        index: 0,
        day: dateKey(new Date()),
        started: false,
        litany: false,
        stMichael: true,
      });
      void navigate({ to: "/rosary" });
    } else window.location.hash = `#${a.to}`;
  };

  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <article ref={top} className="mt-8 scroll-mt-4">
      <p className="font-serif text-[1.35rem] italic leading-snug">“{entry.question}”</p>
      <p className="mt-1 text-[0.9rem] text-muted-foreground">
        {new Date(entry.at).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" })}
      </p>

      {crisis && <CrisisCard />}

      <section className="card-surface mt-5 p-5">
        {topics.length > 0 && (
          <h2 className="rubric">
            {topics.map((x) => (TL ? x.title.tl : x.title.en)).join(" · ")}
          </h2>
        )}
        <p className="mt-1 text-[1.05rem]">{counselText(topics)}</p>
        <Reflection current={current} />
      </section>

      <h2 className="mt-8 font-serif text-[1.5rem] font-semibold">
        {t("What Scripture says", "Ang sinasabi ng Kasulatan")}
      </h2>
      <div className="mt-2 space-y-5">
        {passages.map((p) => (
          <PassageView
            key={p.key}
            span={p.span}
            selected={sel?.key}
            onSelect={(v) => setSel(sel?.key === v.key ? null : v)}
          />
        ))}
      </div>

      <section className="mt-6 border-t pt-4">
        <h2 className="rubric">{t("Verses used", "Mga talatang ginamit")}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {passages.map((p) => (
            <Link
              key={p.key}
              to="/bible"
              search={{ book: p.span[0], ch: p.span[1], v: p.span[2] }}
              className="inline-flex min-h-10 items-center rounded-full bg-secondary px-3 font-medium"
            >
              {spanLabel(p.span)}
            </Link>
          ))}
        </div>
      </section>

      {actions.length > 0 && (
        <section className="mt-7">
          <h2 className="font-serif text-[1.35rem] font-semibold">
            {t("Take it to prayer", "Dalhin sa panalangin")}
          </h2>
          <List className="mt-3">
            {actions.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => go(a)}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left font-semibold"
              >
                {a.label}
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
            putCounsel({ ...(history.find((h) => h.id === entry.id) ?? entry), saved: !saved })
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
          <p className="text-[0.95rem] text-muted-foreground">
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

      {sel && (
        <VerseActions
          vkey={sel.key}
          label={refLabel(sel.key)}
          text={sel.text}
          onClose={() => setSel(null)}
        />
      )}
      {sel && <div className="h-64" aria-hidden />}
    </article>
  );
}

function Reflection({ current }: { current: Current }) {
  const status = useAiStatus();
  const [prefs] = useCounselPrefs();
  const [history] = useCounselHistory();
  const stored = history.find((h) => h.id === current.entry.id)?.reflection;
  const [live, setLive] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);
  const nat = useNativeAi();
  // The larger AI from Settings, when turned on and downloaded; else the small one.
  const big = nat.prefs.enabled && nat.status.kind === "ready";
  const ready = big || status.kind === "ready";
  const checked = useMemo(
    () =>
      notesReflection(
        current.entry.topicIds,
        current.passages.map((p) => p.key),
      ),
    [current],
  );

  const write = async () => {
    if (writing) return;
    setWriting(true);
    setNote(null);
    setLive("");
    abort.current = new AbortController();
    try {
      const context = await reflectionContext(current.passages.map((p) => p.key));
      const topics = current.entry.topicIds
        .map((tid) => COUNSEL_TOPICS.find((x) => x.id === tid))
        .filter((x) => !!x);
      const practices = counselActions(topics).map((a) => a.label);
      const out = await (big ? writeNativeReflection : writeReflection)(
        current.entry.question,
        context,
        practices,
        setLive,
        abort.current.signal,
      );
      if (out.text.split(/\s+/).length < 12) {
        setNote(
          t(
            "The AI could not write a useful reflection this time. The verses above are your answer.",
            "Hindi nakasulat ang AI ng maayos na pagninilay ngayon. Ang mga talata sa itaas ang iyong sagot.",
          ),
        );
        setLive(null);
      } else {
        setLive(null);
        const e = history.find((h) => h.id === current.entry.id) ?? current.entry;
        putCounsel({ ...e, reflection: out.text });
      }
    } catch (e) {
      if (!abort.current?.signal.aborted) setNote(e instanceof Error ? e.message : String(e));
      setLive(null);
    } finally {
      setWriting(false);
      abort.current = null;
    }
  };

  useEffect(() => {
    if (!checked && !started.current && !stored && ready && prefs.autoReflect) {
      started.current = true;
      void write();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => () => abort.current?.abort(), []);

  if (checked)
    return (
      <div className="mt-4 border-t pt-4">
        <h3 className="rubric">
          {t("Reflection", "Pagninilay")}
          {TL ? " (sa Ingles)" : ""}
        </h3>
        <p className="mt-1 font-serif text-[1.2rem] leading-relaxed">{checked}</p>
        <p className="mt-2 text-[0.88rem] text-muted-foreground">
          {t(
            "Written beforehand for these verses and checked against them. It is not a priest or a doctor.",
            "Isinulat nang maaga para sa mga talatang ito at sinuri laban sa mga ito. Hindi ito pari o doktor.",
          )}
        </p>
      </div>
    );
  if (!aiSupported() && !big) return null;
  const text = live ?? stored;

  return (
    <div className="mt-4 border-t pt-4">
      {text !== undefined && text !== null && (
        <>
          <h3 className="rubric">
            {t("Reflection", "Pagninilay")}
            {TL ? " (sa Ingles)" : ""}
          </h3>
          {writing && !text && (
            <p className="mt-1 text-muted-foreground">
              {t(
                "Reading the verses and your question… on a phone this takes about a minute, longer the first time.",
                "Binabasa ang mga talata at ang iyong tanong… sa telepono, mga isang minuto ito, mas matagal sa unang beses.",
              )}
            </p>
          )}
          <p className="mt-1 font-serif text-[1.2rem] leading-relaxed" aria-live="polite">
            {text}
            {writing && (
              <span
                className="ml-0.5 inline-block h-5 w-2 animate-pulse bg-primary align-middle"
                aria-hidden
              />
            )}
          </p>
          <p className="mt-2 text-[0.88rem] text-muted-foreground">
            {big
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
      {writing && (
        <Btn variant="quiet" className="mt-3" onClick={() => abort.current?.abort()}>
          <Square className="size-4" aria-hidden /> {t("Stop", "Itigil")}
        </Btn>
      )}
      {!big && status.kind === "loading" && (
        <p className="mt-2 text-muted-foreground">
          {t(
            "Opening the AI… the first time takes a little while.",
            "Binubuksan ang AI… medyo matagal sa unang beses.",
          )}
        </p>
      )}
      {note && <p className="mt-2 text-[0.95rem] text-muted-foreground">{note}</p>}
      {!writing && !stored && ready && (
        <Btn variant="outline" className="mt-1" onClick={() => void write()}>
          {t(
            "Write a reflection with the offline AI",
            "Sumulat ng pagninilay gamit ang offline AI",
          )}
        </Btn>
      )}
      {!big &&
        (status.kind === "none" || status.kind === "downloading" || status.kind === "error") && (
          <AiDownloadCard />
        )}
    </div>
  );
}

function AiDownloadCard() {
  const status = useAiStatus();
  const mb = (n: number) => Math.round(n / (1024 * 1024));
  return (
    <div>
      <h3 className="font-semibold">
        {t(
          "Add a written reflection (optional)",
          "Magdagdag ng nakasulat na pagninilay (opsyonal)",
        )}
      </h3>
      <p className="mt-1 text-[0.95rem] text-muted-foreground">
        {t(
          `A small AI can write a few sentences from these verses. It is a one-time download of about ${AI_MODEL.approxMB} MB (Wi-Fi recommended). After that it works offline, and your questions never leave this phone.`,
          `Kaya ng isang maliit na AI na sumulat ng ilang pangungusap mula sa mga talatang ito. Isang beses lang itong ida-download, mga ${AI_MODEL.approxMB} MB (mas mabuti sa Wi-Fi). Pagkatapos, gumagana na ito nang offline, at hindi lalabas sa teleponong ito ang iyong mga tanong.`,
        )}
      </p>
      {status.kind === "downloading" ? (
        <div className="mt-3">
          <div
            className="h-2 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-valuenow={Math.round((status.loaded / status.total) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${Math.min(100, (status.loaded / status.total) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[0.95rem] text-muted-foreground">
              {mb(status.loaded)} / {mb(status.total)} MB
            </span>
            <Btn variant="ghost" onClick={cancelDownload} className="px-3">
              <X className="size-4" aria-hidden /> {t("Cancel", "Kanselahin")}
            </Btn>
          </div>
        </div>
      ) : (
        <>
          {status.kind === "error" && <p className="mt-2 text-rubric">{status.message}</p>}
          <Btn variant="outline" className="mt-3" onClick={() => void downloadModel()}>
            <Download className="size-5" aria-hidden />
            {status.kind === "error"
              ? t("Try again", "Subukang muli")
              : t(
                  `Download the AI (${AI_MODEL.approxMB} MB)`,
                  `I-download ang AI (${AI_MODEL.approxMB} MB)`,
                )}
          </Btn>
        </>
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
              onClick={() => {
                void navigate({ to: "/counsel", search: { id: h.id } });
                window.scrollTo(0, 0);
              }}
              className={`min-h-14 flex-1 py-2 text-left ${h.id === activeId ? "text-primary" : ""}`}
            >
              <span className="line-clamp-2 font-serif text-[1.12rem] leading-snug">
                {h.saved && (
                  <Bookmark
                    className="mr-1 inline size-4 fill-current text-rubric"
                    aria-label={t("Saved", "Naka-save")}
                  />
                )}
                {h.question}
              </span>
              <span className="block text-[0.88rem] text-muted-foreground">
                {new Date(h.at).toLocaleDateString(LOCALE, { dateStyle: "medium" })}
              </span>
            </button>
            <IconBtn label={t("Delete", "Burahin")} onClick={() => deleteCounsel(h.id)}>
              <Trash2 className="size-5" aria-hidden />
            </IconBtn>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function AiSettings() {
  const [prefs, setPrefs] = useCounselPrefs();
  const status = useAiStatus();
  const [history] = useCounselHistory();
  return (
    <Section title={t("Privacy and AI", "Privacy at AI")}>
      <List>
        <Switch
          label={t("Keep my questions on this phone", "Itago ang mga tanong ko sa teleponong ito")}
          detail={t(
            "Turn off to forget each question when you leave. Saved ones stay.",
            "I-off para makalimutan ang bawat tanong pag-alis mo. Mananatili ang mga naka-save.",
          )}
          checked={prefs.keep}
          onChange={(v) => {
            setPrefs({ keep: v });
            if (!v) clearCounsel(true);
          }}
        />
        {aiSupported() && (
          <Switch
            label={t("Write reflections automatically", "Awtomatikong sumulat ng pagninilay")}
            detail={t("When the offline AI is downloaded.", "Kapag na-download na ang offline AI.")}
            checked={prefs.autoReflect}
            onChange={(v) => setPrefs({ autoReflect: v })}
          />
        )}
      </List>
      <div className="mt-4 flex flex-wrap gap-2">
        {history.length > 0 && (
          <Btn variant="outline" onClick={() => clearCounsel(false)}>
            <Trash2 className="size-5" aria-hidden />{" "}
            {t("Delete all questions", "Burahin lahat ng tanong")}
          </Btn>
        )}
        {(status.kind === "ready" || status.kind === "loading") && (
          <Btn variant="outline" onClick={() => void deleteModel()}>
            <Trash2 className="size-5" aria-hidden />{" "}
            {t(
              `Remove the AI (${AI_MODEL.approxMB} MB)`,
              `Alisin ang AI (${AI_MODEL.approxMB} MB)`,
            )}
          </Btn>
        )}
      </div>
      <p className="mt-4 text-[0.9rem] text-muted-foreground">
        {t(
          "Verses are found on this phone by meaning (all-MiniLM-L6-v2) and by words. The optional AI is SmolLM2 360M Instruct, run by llama.cpp. Nothing you type is sent anywhere.",
          "Hinahanap ang mga talata sa teleponong ito ayon sa kahulugan (all-MiniLM-L6-v2) at sa mga salita. Ang opsyonal na AI ay SmolLM2 360M Instruct, pinatatakbo ng llama.cpp. Walang ipinapadala kahit saan ang anumang isinusulat mo.",
        )}
      </p>
    </Section>
  );
}
