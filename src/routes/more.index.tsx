import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookHeart,
  BookOpen,
  Bookmark,
  Download,
  Candle,
  Info,
  Checklist,
  Settings2,
} from "@/components/icons";
import { Btn, List, Page, Row, Section, btnClass } from "@/components/app-ui";
import { useState } from "react";
import { ETHIOPIC_NAME, useEthiopicShown } from "@/data/ethiopic";
import { PLANS } from "@/data/plans";
import { usePlanProgress } from "@/lib/plans-store";
import { useToday } from "@/lib/now";
import { lastWeek, useStreak } from "@/lib/streak";
import { LOCALE, t } from "@/lib/lang";

export const Route = createFileRoute("/more/")({
  component: MorePage,
});

function MorePage() {
  const { streak, days, best } = useStreak();
  const [progress] = usePlanProgress();
  const [allPlans, setAllPlans] = useState(false);
  const begun = PLANS.filter((p) => progress[p.id]);
  const shown = allPlans ? PLANS : begun.length ? begun : PLANS.slice(0, 2);
  const week = lastWeek(days, useToday());
  const [ethiopic, setEthiopic] = useEthiopicShown();

  return (
    <Page
      title={t("More", "Iba pa")}
      action={
        <Link to="/more/settings" className={btnClass("outline", "shrink-0 px-4")}>
          <Settings2 className="size-5" aria-hidden /> {t("Settings", "Mga Setting")}
        </Link>
      }
    >
      <section className="card-surface p-5">
        {days.length === 0 ? (
          <>
            <h2 className="font-serif text-heading font-semibold">
              {t("Days of prayer", "Mga araw ng pananalangin")}
            </h2>
            <p className="mt-1 text-muted-foreground">
              {t(
                "Each day you keep your plan of life, a mark fills in here.",
                "Sa bawat araw na tinutupad mo ang iyong plano ng buhay, may markang mapupuno rito.",
              )}
            </p>
          </>
        ) : (
          <>
            <p className="font-serif text-page font-semibold leading-none">{streak}</p>
            <p className="mt-1 text-muted-foreground">
              {t(
                `day${streak === 1 ? "" : "s"} of prayer in a row · best ${best} · ${days.length} in all`,
                `araw ng pananalangin na sunod-sunod · pinakamahaba ${best} · ${days.length} lahat`,
              )}
            </p>
          </>
        )}
        <ol
          className="mt-4 grid grid-cols-7 gap-1 text-center"
          aria-label={t("The last seven days", "Ang huling pitong araw")}
        >
          {week.map((d) => (
            <li key={d.date.toISOString()} className="flex flex-col items-center gap-1.5">
              <span
                className={`size-7 rounded-full ${d.prayed ? "bg-primary" : "border-2 border-control"} ${d.today ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : ""}`}
              />
              <span className="text-tab text-muted-foreground">
                {d.date.toLocaleDateString(LOCALE, { weekday: "narrow" })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Section title={t("Reading plans", "Mga plano sa pagbasa")}>
        <List>
          {shown.map((p) => {
            const done = progress[p.id]?.length ?? 0;
            const pct = Math.round((done / p.days.length) * 100);
            return (
              <Link
                key={p.id}
                to="/more/plans/$id"
                params={{ id: p.id }}
                className="block px-4 py-3"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-small text-muted-foreground">
                    {done > 0
                      ? t(
                          `Day ${Math.min(done + 1, p.days.length)} of ${p.days.length}`,
                          `Araw ${Math.min(done + 1, p.days.length)} sa ${p.days.length}`,
                        )
                      : t(`${p.days.length} days`, `${p.days.length} araw`)}
                  </span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-secondary">
                  <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                </span>
              </Link>
            );
          })}
        </List>
        {shown.length < PLANS.length && (
          <Btn variant="quiet" className="mt-3 w-full" onClick={() => setAllPlans(true)}>
            {t(`All ${PLANS.length} plans`, `Lahat ng ${PLANS.length} plano`)}
          </Btn>
        )}
      </Section>

      <Section
        title={t("Reference", "Sanggunian")}
        aside={
          <button
            type="button"
            onClick={() => setEthiopic(!ethiopic)}
            aria-expanded={ethiopic}
            className="-mr-2 min-h-11 px-3 text-small font-semibold text-primary"
          >
            {ethiopic ? t("Hide", "Itago") : t("Show", "Ipakita")}
          </button>
        }
      >
        {ethiopic ? (
          <List>
            <Link to="/more/ethiopic" className="block">
              <Row
                icon={<BookOpen className="size-5" aria-hidden />}
                title={ETHIOPIC_NAME}
                detail={t(
                  "The larger Bible of the Ethiopian Church, for study only. Extra-canonical books are marked.",
                  "Ang mas malaking Bibliya ng Simbahan ng Etiopia, para sa pag-aaral lamang. May marka ang mga aklat na labas sa kanon.",
                )}
              />
            </Link>
          </List>
        ) : (
          <p className="text-small text-muted-foreground">
            {t(
              "The Ethiopian canon reference is hidden.",
              "Nakatago ang sanggunian ng kanon ng Etiopia.",
            )}
          </p>
        )}
      </Section>

      <Section title={t("Yours", "Iyo")}>
        <List>
          <Link to="/counsel" className="block">
            <Row
              icon={<BookHeart className="size-5" aria-hidden />}
              title={t("Ask Scripture", "Magtanong sa Kasulatan")}
              detail={t(
                "Find what the Bible says about what you are going through",
                "Alamin ang sinasabi ng Bibliya sa pinagdadaanan mo",
              )}
            />
          </Link>
          <Link to="/plan" className="block">
            <Row
              icon={<Checklist className="size-5" aria-hidden />}
              title={t("Plan of life", "Plano ng buhay")}
              detail={t(
                "The practices on your Today screen",
                "Ang mga gawain sa iyong Ngayon na screen",
              )}
            />
          </Link>
          <Link to="/more/intentions" className="block">
            <Row
              icon={<Candle className="size-5" aria-hidden />}
              title={t("Prayer intentions", "Mga intensyon sa dasal")}
            />
          </Link>
          <Link to="/more/saved" className="block">
            <Row
              icon={<Bookmark className="size-5" aria-hidden />}
              title={t("Saved verses", "Mga naka-save na talata")}
              detail={t("Bookmarks, highlights and notes", "Mga bookmark, highlight at tala")}
            />
          </Link>
          <Link to="/more/backup" className="block">
            <Row
              icon={<Download className="size-5" aria-hidden />}
              title={t("Backup", "Backup")}
              detail={t(
                "Save a copy of your notes and highlights, or restore one",
                "Mag-save ng kopya ng iyong mga tala at highlight, o ibalik ito",
              )}
            />
          </Link>
        </List>
      </Section>

      <List className="mt-6">
        <Link to="/more/about" className="block">
          <Row
            icon={<Info className="size-5" aria-hidden />}
            title={t("About", "Tungkol")}
            detail={t("Why I made Sinner's Help", "Bakit ko ginawa ang Sinner's Help")}
          />
        </Link>
      </List>
      <p className="mt-8 text-center text-small text-muted-foreground">
        {t(
          "Sinner's Help works without internet. Scripture: Douay-Rheims and Catholic Public Domain Version, both public domain.",
          "Gumagana ang Sinner's Help kahit walang internet. Kasulatan: Douay-Rheims at Catholic Public Domain Version, kapwa nasa pampublikong domain.",
        )}
      </p>
    </Page>
  );
}
