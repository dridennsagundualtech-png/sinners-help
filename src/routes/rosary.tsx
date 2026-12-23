import { createFileRoute, useHydrated } from "@tanstack/react-router";
import { useMemo } from "react";
import { RotateCcw } from "@/components/icons";
import { BeadPrayer, PrayBar } from "@/components/bead-prayer";
import { BeadRing } from "@/components/bead-ring";
import { Btn, IconBtn, List, Page, Switch } from "@/components/app-ui";
import { MYSTERY_SETS, mysteriesForDate, type MysterySetId } from "@/data/rosary";
import { rosarySteps } from "@/lib/steps";
import { useLocal } from "@/lib/storage";
import { dateKey } from "@/lib/liturgy";
import { undoToast } from "@/lib/toast";
import { parseDay, useToday } from "@/lib/now";
import { isOver } from "@/lib/unfinished";
import { IntentionsBox } from "@/components/intentions-box";
import { t } from "@/lib/lang";

const TITLE = t("Holy Rosary", "Banal na Rosaryo");
/** "Joyful" / "Tuwa": the short name of a set for the chips. */
const shortName = (name: string) => name.replace(" Mysteries", "").replace("Mga Misteryo ng ", "");

export const Route = createFileRoute("/rosary")({
  component: RosaryPage,
});

interface Progress {
  set: MysterySetId | null;
  index: number;
  /** The day it was begun (or the mysteries were chosen). */
  day: string;
  /** When the last step was taken. */
  at?: number;
  started: boolean;
  litany: boolean;
  stMichael: boolean;
}

const INIT: Progress = {
  set: null,
  index: 0,
  day: "",
  started: false,
  litany: false,
  stMichael: true,
};

function RosaryPage() {
  const hydrated = useHydrated();
  const [p, setP] = useLocal<Progress>("sc.rosary", INIT);
  const now = useToday();
  const today = dateKey(now);
  const todaySet = hydrated ? mysteriesForDate(now) : "glorious";
  // One left unfinished on another day starts fresh with today's mysteries; one still being
  // prayed at midnight carries on.
  const over = (x: Progress) =>
    isOver(
      x,
      today,
      x.index >=
        rosarySteps(x.set ?? todaySet, { litany: x.litany, stMichael: x.stMichael }).length,
    );
  const stale = hydrated && over(p);
  const setId: MysterySetId = p.set && !stale ? p.set : todaySet;
  const started = !stale && (p.started || p.index > 0);
  const steps = useMemo(
    () => rosarySteps(setId, { litany: p.litany, stMichael: p.stMichael }),
    [setId, p.litany, p.stMichael],
  );
  const index = stale ? 0 : Math.min(p.index, steps.length);

  const update = (patch: Partial<Progress>) =>
    setP((prev) => {
      const fresh = prev.day === "" || over(prev);
      const next = {
        ...INIT,
        ...prev,
        ...(fresh ? { index: 0, started: false, day: today } : {}),
        set: setId,
        at: Date.now(),
        ...patch,
      };
      // Begun again from the start: it belongs to today.
      return next.index === 0 ? { ...next, day: today } : next;
    });

  if (!hydrated) return <Page title={TITLE}>{null}</Page>;
  const set = MYSTERY_SETS[setId];

  if (started) {
    return (
      <Page
        compact
        title={set.name}
        action={
          <IconBtn
            label={t("Start over", "Magsimula muli")}
            onClick={() => {
              const before = p;
              update({ started: false, index: 0 });
              undoToast(t("Rosary started over", "Inulit ang Rosaryo"), () => setP(before));
            }}
            className="shrink-0"
          >
            <RotateCcw className="size-5" aria-hidden />
          </IconBtn>
        }
      >
        <BeadPrayer
          steps={steps}
          index={index}
          onIndex={(i) => update({ index: i, started: true })}
          doneLabel={t("Rosary prayed", "Nadasal na ang Rosaryo")}
          pathItem="rosary"
          day={parseDay(p.day || today)}
          shareMessage={t(
            `I prayed the ${set.name} of the Holy Rosary today. Queen of the Holy Rosary, pray for us.`,
            `Nadasal ko ngayon ang ${set.name} ng Banal na Rosaryo. Reyna ng Santo Rosaryo, ipanalangin mo kami.`,
          )}
        />
      </Page>
    );
  }

  return (
    <Page
      title={TITLE}
      subtitle={t(
        `Today: the ${MYSTERY_SETS[todaySet].name}`,
        `Ngayon: ang ${MYSTERY_SETS[todaySet].name}`,
      )}
    >
      <div role="radiogroup" aria-label={t("Mysteries", "Mga Misteryo")} className="four-choices">
        {(Object.keys(MYSTERY_SETS) as MysterySetId[]).map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === setId}
            onClick={() => update({ set: id, index: 0 })}
            className={`min-h-11 rounded-full px-1 text-small font-semibold ${id === setId ? "bg-foreground text-background" : "bg-secondary"}`}
          >
            {shortName(MYSTERY_SETS[id].name)}
          </button>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-5">
        <BeadRing current={-1} className="w-28 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-serif text-title font-semibold leading-tight">{set.name}</h2>
          <p className="mt-1 text-muted-foreground">
            {t(`Prayed on ${set.days.replace(" & ", " and ")}`, `Dinadasal tuwing ${set.days}`)}
          </p>
        </div>
      </div>

      <ol className="mt-5 space-y-3">
        {set.mysteries.map((m, i) => (
          <li key={m.title} className="flex gap-3">
            <span className="w-5 shrink-0 text-right font-serif text-lead text-rubric">
              {i + 1}
            </span>
            <span>
              <span className="block font-serif text-lead leading-snug">{m.title}</span>
              <span className="block text-small text-muted-foreground">
                {m.scripture} · {t("Fruit", "Bunga")}: {m.fruit}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <h2 className="mt-9 font-serif text-heading font-semibold">
        {t("Before you begin", "Bago ka magsimula")}
      </h2>
      <div className="mt-3">
        <IntentionsBox />
      </div>
      <List>
        <Switch
          label={t("Litany of Loreto", "Litanya ng Mahal na Birhen")}
          detail={t("After the Hail, Holy Queen", "Pagkatapos ng Aba Po, Santa Mariang Hari")}
          checked={p.litany}
          onChange={(v) => update({ litany: v })}
        />
        <Switch
          label={t("Prayer to Saint Michael", "Dasal kay San Miguel")}
          detail={t("At the end", "Sa huli")}
          checked={p.stMichael}
          onChange={(v) => update({ stMichael: v })}
        />
      </List>
      <p className="mt-4 text-small text-muted-foreground">
        {t(
          "Tap the beads or Next to move on. Your place is kept if you close the app, until the end of the day.",
          "Pindutin ang mga butil o ang Susunod upang magpatuloy. Naitatabi ang iyong puwesto kahit isara mo ang app, hanggang matapos ang araw.",
        )}
      </p>
      <PrayBar>
        <Btn className="flex-1" onClick={() => update({ started: true, index: 0 })}>
          {t("Begin the Rosary", "Simulan ang Rosaryo")}
        </Btn>
      </PrayBar>
    </Page>
  );
}
