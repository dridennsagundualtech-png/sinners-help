import { ChevronLeft, Pause, RotateCcw, Share2, Volume2 } from "@/components/icons";
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { BeadRing } from "./bead-ring";
import { Btn, IconBtn, LoadingLabel, PrayerText } from "./app-ui";
import { beadAt, decadeHailMaryRun, type Step } from "@/lib/steps";
import { markPath, type PathItem } from "@/lib/streak";
import { useLocal } from "@/lib/storage";
import { prefetchSpeech, speak, stopSpeaking, useVoiceLoading } from "@/lib/speech";
import { useStayAwake } from "@/lib/awake";
import { shareText } from "@/lib/share";
import { undoToast, useBottomBar } from "@/lib/toast";
import { tick } from "@/lib/native";
import { refLabel, usePassage, verseKey } from "@/data/bible";
import { TL, t } from "@/lib/lang";
import { prayerReading } from "@/lib/read-along";

const ORDINAL = t(
  ["", "First", "Second", "Third", "Fourth", "Fifth"],
  ["", "Unang", "Ikalawang", "Ikatlong", "Ikaapat na", "Ikalimang"],
);
const FRUIT = t("Fruit of the mystery", "Bunga ng misteryo");

function MysteryQuote({ step }: { step: Step }) {
  const verses = usePassage(step.quote ? [step.quote] : undefined);
  if (!step.quote) return null;
  const [book, ch, v] = step.quote;
  return (
    <figure className="my-5 border-l-2 border-primary pl-4">
      <blockquote className="scripture italic">
        {verses?.map((x) => x.text).join(" ") ?? " "}
      </blockquote>
      <figcaption className="mt-1 text-small text-muted-foreground">
        {refLabel(verseKey(book, ch, v))}
      </figcaption>
    </figure>
  );
}

/** What the guided audio reads for a step (rubrics in parentheses and ℣/℟ marks left out). */
const readingOf = (s: Step) =>
  prayerReading([`${s.title}.`, s.fruit ? `${FRUIT}: ${s.fruit}.` : ""], s.text);
const spoken = (s: Step) => readingOf(s).text;

/** One-step-at-a-time bead prayer. Parent owns `index` (persisted). */
export function BeadPrayer({
  steps,
  index,
  onIndex,
  doneLabel,
  pathItem,
  day,
  shareMessage,
}: {
  steps: Step[];
  index: number;
  onIndex: (i: number) => void;
  doneLabel: string;
  pathItem: PathItem;
  /** The day it was begun: finished after midnight, it still counts for that day. */
  day: Date;
  shareMessage: string;
}) {
  const finished = index >= steps.length;
  useStayAwake(!finished);
  const [audio, setAudio] = useLocal<boolean>("sc.audioGuide", false);
  // Ticked the moment the last step is taken. (Not whenever this opens finished: yesterday's
  // chaplet would then tick itself today.)
  const moveTo = (i: number) => {
    if (i >= steps.length && index < steps.length) markPath(pathItem, day);
    onIndex(i);
  };
  const moveRef = useRef(moveTo);
  moveRef.current = moveTo;
  const textRef = useRef<HTMLDivElement>(null);
  useWordsInView(textRef, index);
  const ten = finished ? null : decadeHailMaryRun(steps, index);
  const voiceLoading = useVoiceLoading(`step-${index}`);

  // Guided audio: read the step aloud, then move on by itself.
  useEffect(() => {
    if (!audio || finished) return;
    const s = steps[index];
    if (!s) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    speak(`step-${index}`, spoken(s), () => {
      timer = setTimeout(() => moveRef.current(index + 1), 500);
    });
    // Prepare the next prayer while this one plays, so there is no wait between them.
    const next = steps[index + 1];
    if (next) prefetchSpeech(spoken(next));
    return () => clearTimeout(timer);
  }, [audio, index, finished, steps]);

  useEffect(() => () => stopSpeaking(), []);

  if (finished) {
    return (
      <div className="pt-2 text-center">
        <BeadRing current={60} className="mx-auto w-44" />
        <h2 className="mt-5 font-serif text-title font-semibold">{doneLabel}</h2>
        <p className="mt-2 text-muted-foreground">
          {t(
            "Thanks be to God. It's ticked on today's plan.",
            "Salamat sa Diyos. Naitala na ito sa plano mo ngayon.",
          )}
        </p>
        <p className="scripture mx-auto mt-5 max-w-sm italic">
          {t(
            "“Whatsoever you shall ask the Father in my name, that will I do.”",
            "“Anumang hingin ninyo sa Ama sa Aking pangalan, iyon ay gagawin Ko.”",
          )}
        </p>
        <p className="mt-1 text-small text-muted-foreground">{t("John 14:13", "Juan 14:13")}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Btn variant="outline" onClick={() => onIndex(steps.length - 1)}>
            <ChevronLeft className="size-5" aria-hidden /> {t("Back", "Bumalik")}
          </Btn>
          <Btn variant="outline" onClick={() => shareText(shareMessage)}>
            <Share2 className="size-5" aria-hidden /> {t("Share", "Ibahagi")}
          </Btn>
          <Btn onClick={() => onIndex(0)}>
            <RotateCcw className="size-5" aria-hidden /> {t("Pray again", "Magdasal muli")}
          </Btn>
        </div>
      </div>
    );
  }

  const step = steps[index]!;
  const go = (i: number) => {
    stopSpeaking();
    tick();
    moveTo(i);
  };
  const next = () => go(index + 1);
  const back = () => go(Math.max(0, index - 1));
  const skip = () => {
    if (!ten) return;
    go(ten.to);
    undoToast(
      t(
        `${ten.to - index} Hail Marys counted as prayed`,
        `${ten.to - index} Aba Ginoong Maria ang itinuring na nadasal`,
      ),
      () => go(index),
    );
  };
  const pct = Math.round((index / steps.length) * 100);
  const hail = /(\d+) (?:of|sa) (10|3)$/.exec(step.subtitle ?? "");
  const read = audio ? { rid: `step-${index}`, at: readingOf(step).at } : undefined;

  return (
    <div>
      <div className="relative">
        <button
          type="button"
          onClick={next}
          className="mx-auto block w-[clamp(72px,calc((100dvh-600px)*0.78-(var(--text-scale)-1)*300px),168px)]"
          aria-label={t("Next prayer", "Susunod na dasal")}
        >
          <BeadRing current={beadAt(steps, index)} className="w-full" />
        </button>
        <IconBtn
          label={
            audio
              ? t("Turn guided audio off", "Patayin ang gabay na boses")
              : t(
                  "Guided audio: read each prayer aloud",
                  "Gabay na boses: basahin nang malakas ang bawat dasal",
                )
          }
          onClick={() => {
            if (audio) stopSpeaking();
            setAudio(!audio);
          }}
          aria-pressed={audio}
          className={`absolute right-0 top-0 ${audio ? "bg-primary text-primary-foreground hover:bg-primary" : "bg-secondary"}`}
        >
          {audio ? (
            <Pause className="size-5" aria-hidden />
          ) : (
            <Volume2 className="size-5" aria-hidden />
          )}
        </IconBtn>
      </div>

      <div className="mt-3 h-1 overflow-hidden rounded-full bg-secondary" aria-hidden>
        <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>

      {audio && voiceLoading !== null && (
        <p className="mt-3 text-center text-small text-muted-foreground">
          <LoadingLabel done={voiceLoading} />
        </p>
      )}
      <div ref={textRef} className="pt-4">
        <div aria-live="polite">
          {step.mystery ? (
            <>
              <p className="rubric">
                {TL ? step.subtitle : step.subtitle?.replace(/^(\w+) /, `The $1 `)}
              </p>
              <h2 className="mt-1 font-serif text-title font-semibold leading-tight">
                {step.title}
              </h2>
              {step.fruit && (
                <p className="mt-2 text-muted-foreground">
                  {FRUIT}: <span className="font-semibold text-foreground">{step.fruit}</span>
                </p>
              )}
              <MysteryQuote step={step} />
              <PrayerText text={step.text} read={read} />
              <p className="mt-4 text-small text-muted-foreground">
                {t("Read more", "Basahin pa")}: {step.scripture}
              </p>
            </>
          ) : (
            <>
              {step.subtitle && (
                <p className="rubric">
                  {hail ? step.subtitle.replace(/ · \d+ (?:of|sa) (10|3)$/, "") : step.subtitle}
                </p>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="min-w-0 font-serif text-[min(1.75rem,8.2vw)] font-semibold leading-tight">
                  {step.title}
                </h2>
                {hail && (
                  <span
                    className="shrink-0 font-serif text-[min(1.4rem,6.6vw)] text-muted-foreground"
                    aria-label={t(`${hail[1]} of ${hail[2]}`, `${hail[1]} sa ${hail[2]}`)}
                  >
                    {hail[1]}/{hail[2]}
                  </span>
                )}
              </div>
              <PrayerText text={step.text} className="mt-3" read={read} />
            </>
          )}
        </div>
        <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-small text-muted-foreground">
          <p>
            {t(`Step ${index + 1} of ${steps.length}`, `Hakbang ${index + 1} sa ${steps.length}`)}
            {step.mystery
              ? t(` · ${ORDINAL[step.mystery]} decade`, ` · ${ORDINAL[step.mystery]} misteryo`)
              : ""}
          </p>
          {ten && (
            <button type="button" onClick={skip} className="min-h-11 font-semibold text-primary">
              {t("Skip to Glory Be", "Lumaktaw sa Luwalhati")}
            </button>
          )}
        </div>
      </div>

      <PrayBar>
        <Btn
          variant="outline"
          onClick={back}
          disabled={index === 0}
          aria-label={t("Back", "Bumalik")}
          className="px-4"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Btn>
        <Btn className="flex-1" onClick={next}>
          {index === steps.length - 1 ? t("Finish", "Tapusin") : t("Next", "Susunod")}
        </Btn>
      </PrayBar>
    </div>
  );
}

/** Begin, Back and Next: always in the same place, above the navigation. */
export function PrayBar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useBottomBar(ref);
  return (
    <>
      <div className="h-20" aria-hidden />
      <div
        ref={ref}
        data-pray-bar
        className="fixed inset-x-0 bottom-(--above-nav) z-10 border-t bg-background"
      >
        <div className="mx-auto flex max-w-xl gap-3 px-4 py-3">{children}</div>
      </div>
    </>
  );
}

/**
 * Keeps the prayer in view from step to step: the beads stay on the screen as long as there is
 * room for them, but the words come first. A prayer too long for the screen starts at its top.
 */
function useWordsInView(ref: RefObject<HTMLDivElement | null>, index: number) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let put = -1;
    const align = () => {
      const bar = document.querySelector<HTMLElement>("[data-pray-bar]");
      if (!bar) return;
      const css = getComputedStyle(bar);
      const { top, bottom } = el.getBoundingClientRect();
      const floor = window.innerHeight - (parseFloat(css.bottom) || 0) - bar.offsetHeight;
      const need = bottom + window.scrollY - floor;
      const most = top + window.scrollY - (parseFloat(css.getPropertyValue("--safe-top")) || 0);
      window.scrollTo(0, Math.max(0, Math.min(need, most)));
      put = window.scrollY;
    };
    align();
    // The verse of a mystery arrives a moment later; leave the page alone once it is scrolled.
    const ro =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => Math.abs(window.scrollY - put) < 2 && align());
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [ref, index]);
}
