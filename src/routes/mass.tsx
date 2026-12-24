import { createFileRoute, Link, useHydrated, useNavigate } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight, Share2 } from "@/components/icons";
import { useState } from "react";
import { Btn, IconBtn, ListenButton, Page } from "@/components/app-ui";
import {
  VerseActions,
  VerseSpan,
  useVersePicks,
  type VersePicks,
} from "@/components/verse-actions";
import { TRANSLATIONS, usePassage, useTranslation } from "@/data/bible";
import { getToday } from "@/lib/today";
import { dateKey } from "@/lib/liturgy";
import { parseDay, useTodayKey } from "@/lib/now";
import { markPath, useStreak } from "@/lib/streak";
import { useStayAwake } from "@/lib/awake";
import { shareText } from "@/lib/share";
import { useSettings } from "@/lib/settings";
import { rankText, seasonName, type Reading } from "@/lib/mass-day";
import { LOCALE, t as l } from "@/lib/lang";
import { makeReading } from "@/lib/read-along";

export const Route = createFileRoute("/mass")({
  validateSearch: (s: Record<string, unknown>): { d?: string } =>
    typeof s["d"] === "string" && /^\d{4}-\d\d-\d\d$/.test(s["d"]) ? { d: s["d"] } : {},
  component: MassPage,
});

const shift = (k: string, n: number) => {
  const d = parseDay(k);
  return dateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};

/** The Sunday after a day. */
const sunday = (k: string) => shift(k, 7 - parseDay(k).getDay());

// Books whose verse numbers differ between the Latin Vulgate (Douay-Rheims) and modern lectionaries.
const RENUMBERED = new Set(["SIR", "TOB", "JDT", "EST"]);

function MassPage() {
  const hydrated = useHydrated();
  const { d } = Route.useSearch();
  const navigate = useNavigate();
  const { todayItems } = useStreak();
  const { settings } = useSettings();
  const [tr] = useTranslation();
  const sel = useVersePicks();
  useStayAwake();
  const todayKey = useTodayKey();
  if (!hydrated) return <Page title={l("Today's Mass", "Ang Misa ngayon")}>{null}</Page>;

  const key = d ?? todayKey;
  const isToday = key === todayKey;
  const date = parseDay(key);
  const t = getToday(date, settings.calendar);
  const read = isToday && todayItems.includes("readings");
  const go = (k: string) => {
    sel.clear();
    void navigate({ to: "/mass", search: k === todayKey ? {} : { d: k }, replace: true });
  };

  return (
    <Page
      back={{ to: "/", label: l("Today", "Ngayon") }}
      title={t.mass.title}
      subtitle={
        <>
          <p>
            {date.toLocaleDateString(LOCALE, {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
            {t.mass.subtitle ? ` · ${t.mass.subtitle}` : ""}
          </p>
          <p className="mt-1">
            {t.mass.rankLabel === "Weekday" || t.mass.rankLabel === "Sunday"
              ? seasonName(t.season)
              : `${rankText(t.mass.rankLabel)} · ${seasonName(t.season)}`}{" "}
            · {t.colorName} · {l("Year", "Taon")} {t.mass.sundayCycle}
            {t.mass.season === "Ordinary Time" && date.getDay() !== 0
              ? `, ${t.mass.weekdayCycle === 1 ? "I" : "II"}`
              : ""}
          </p>
        </>
      }
    >
      <div className="-mt-2 mb-5 flex flex-wrap items-center gap-2">
        <IconBtn
          label={l("Previous day", "Nakaraang araw")}
          onClick={() => go(shift(key, -1))}
          className="bg-secondary"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </IconBtn>
        <IconBtn
          label={l("Next day", "Susunod na araw")}
          onClick={() => go(shift(key, 1))}
          className="bg-secondary"
        >
          <ChevronRight className="size-5" aria-hidden />
        </IconBtn>
        <input
          type="date"
          value={key}
          onChange={(e) => e.target.value && go(e.target.value)}
          aria-label={l("Choose a date", "Pumili ng petsa")}
          className="min-h-12 min-w-0 flex-1 basis-32 rounded-xl border border-control bg-card px-3"
        />
        <IconBtn
          label={l("Share", "Ibahagi")}
          onClick={() =>
            shareText(
              `${t.mass.title}\n${t.dateLabel}\n\n${t.mass.about}\n\n${t.mass.readings.map((r) => `${r.label}: ${r.options[0]?.citation ?? ""}`).join("\n")}`,
            )
          }
        >
          <Share2 className="size-5" aria-hidden />
        </IconBtn>
        <Btn variant="quiet" onClick={() => go(sunday(key))} className="flex-1 px-3">
          {l("Next Sunday", "Susunod na Linggo")}
        </Btn>
        {!isToday && (
          <Btn variant="quiet" onClick={() => go(todayKey)} className="flex-1 px-3">
            {l("Today", "Ngayon")}
          </Btn>
        )}
      </div>

      <p className="">{t.mass.about}</p>
      {t.mass.note && <p className="mt-3 font-serif text-lead italic text-rubric">{t.mass.note}</p>}
      {t.mass.memorials
        .filter((m) => m.name !== t.mass.title)
        .map((m) => (
          <p key={m.name} className="mt-3 text-small text-muted-foreground">
            {rankText(m.label)}: {m.name}
            {m.about ? `. ${m.about}` : ""}
          </p>
        ))}

      <p className="mt-6 text-small text-muted-foreground">
        {l("Text", "Teksto")}: {TRANSLATIONS[tr].name}.{" "}
        <Link
          to="/more/settings"
          search={{ open: "bible" }}
          className="inline-block py-2.5 underline underline-offset-4"
        >
          {l("Change", "Palitan")}
        </Link>
      </p>

      <div className="mt-2 space-y-10">
        {t.mass.readings.map((r, i) => (
          <ReadingBlock key={`${key}-${i}`} reading={r} index={i} sel={sel} />
        ))}
      </div>

      {t.mass.readings.some((r) => r.kind === "gospel") && (
        <section className="mt-10 rounded-xl bg-secondary p-5">
          <h2 className="font-serif text-heading font-semibold">
            {l("Pray with the Gospel", "Manalangin gamit ang Ebanghelyo")}
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              {l(
                "Read the Gospel again, slowly.",
                "Basahin muli ang Ebanghelyo, nang dahan-dahan.",
              )}
            </li>
            <li>
              {l(
                "Put yourself in the scene, as one more person there. Watch Jesus and listen to him.",
                "Ilagay ang sarili sa eksena, bilang isa pang taong naroroon. Pagmasdan si Hesus at pakinggan Siya.",
              )}
            </li>
            <li>
              {l(
                "Ask him: Lord, what do you want me to do today?",
                "Itanong sa Kanya: Panginoon, ano ang nais Mong gawin ko ngayon?",
              )}
            </li>
            <li>
              {l(
                "Choose one small thing to do before tonight.",
                "Pumili ng isang maliit na bagay na gagawin bago gumabi.",
              )}
            </li>
          </ol>
          <Link
            to="/learn/$id"
            params={{ id: "work" }}
            className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
          >
            {l("Holiness in ordinary work", "Kabanalan sa karaniwang trabaho")}{" "}
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        </section>
      )}

      {isToday && t.mass.readings.length > 0 && (
        <Btn
          className="mt-8 w-full"
          variant={read ? "outline" : "primary"}
          onClick={() => markPath("readings")}
          disabled={read}
        >
          <Check className="size-5" aria-hidden />{" "}
          {read
            ? l("Read today", "Nabasa na ngayon")
            : l("I have read today's readings", "Nabasa ko na ang mga pagbasa ngayon")}
        </Btn>
      )}

      <VerseActions sel={sel} />
    </Page>
  );
}

const WORD = l(
  "The word of the Lord. ℟. Thanks be to God.",
  "Ang Salita ng Diyos. ℟. Salamat sa Diyos.",
);
const ENDINGS: Partial<Record<Reading["kind"], string>> = {
  first: WORD,
  second: WORD,
  gospel: l(
    "The Gospel of the Lord. ℟. Praise to you, Lord Jesus Christ.",
    "Ang Mabuting Balita ng Panginoon. ℟. Pinupuri Ka namin, Panginoong Hesukristo.",
  ),
};

function ReadingBlock({
  reading,
  index,
  sel,
}: {
  reading: Reading;
  index: number;
  sel: VersePicks;
}) {
  const [choice, setChoice] = useState(0);
  const option = reading.options[choice] ?? reading.options[0]!;
  const verses = usePassage(option.spans.length ? option.spans : undefined);
  const renumbered = option.spans.some((s) => RENUMBERED.has(s[0]));
  // Read-along: the citation, then every verse, as one reading.
  const rid = `mass-${index}-${choice}`;
  const spoken = verses?.length
    ? makeReading([`${option.citation}.`, ...verses.map((v) => v.text)])
    : null;

  if (reading.kind === "sequence") {
    return (
      <section>
        <h2 className="rubric">{reading.label}</h2>
        <p className="mt-1 font-serif text-lead">{option.citation}</p>
      </section>
    );
  }

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 className="rubric">{reading.label}</h2>
          <h3 className="font-serif text-heading font-semibold leading-tight">{option.citation}</h3>
        </div>
        {verses && verses.length > 0 && spoken && (
          <ListenButton id={rid} lang="en" text={spoken.text} className="shrink-0" />
        )}
      </div>
      {reading.options.length > 1 && (
        <div
          className="mt-3 flex flex-wrap gap-2"
          role="radiogroup"
          aria-label={l(`${reading.label} options`, `Mga pagpipilian sa ${reading.label}`)}
        >
          {reading.options.map((o, i) => (
            <button
              key={o.citation}
              type="button"
              role="radio"
              aria-checked={i === choice}
              onClick={() => setChoice(i)}
              className={`min-h-11 rounded-full px-4 text-small font-medium ${i === choice ? "bg-foreground text-background" : "bg-secondary"}`}
            >
              {o.note === "shorter"
                ? l("Shorter form", "Maikling anyo")
                : i === 0 && reading.options[1]?.note === "shorter"
                  ? l("Full reading", "Buong pagbasa")
                  : o.citation}
            </button>
          ))}
        </div>
      )}
      {renumbered && (
        <p className="mt-2 text-small text-muted-foreground">
          {l(
            "This book is numbered differently in Bibles translated from the Latin, so the passage may start or end a verse or two away.",
            "Iba ang pagbilang sa aklat na ito sa mga Bibliyang isinalin mula sa Latin, kaya maaaring magsimula o magtapos ang bahagi nang isa o dalawang talata ang layo.",
          )}
        </p>
      )}
      <div className="scripture mt-3">
        {verses === undefined && (
          <p className="text-muted-foreground">
            {l("Opening the Bible…", "Binubuksan ang Bibliya…")}
          </p>
        )}
        {verses?.length === 0 && (
          <p className="text-muted-foreground">
            {l(
              "This passage isn't in the bundled Bible.",
              "Wala ang bahaging ito sa kasamang Bibliya.",
            )}
          </p>
        )}
        {verses?.map((v, i) => (
          <VerseSpan
            key={v.key}
            vkey={v.key}
            n={v.v}
            text={v.text}
            selected={sel.has(v.key)}
            onSelect={() => sel.tap(v)}
            rid={rid}
            base={spoken?.starts[i + 1]}
          />
        ))}
      </div>
      {ENDINGS[reading.kind] && verses && verses.length > 0 && (
        <p className="mt-3 font-serif text-lead italic text-rubric">{ENDINGS[reading.kind]}</p>
      )}
    </section>
  );
}
