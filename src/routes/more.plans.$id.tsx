import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Btn, Page } from "@/components/app-ui";
import { planById } from "@/data/plans";
import {
  beginPlan,
  finishDay,
  nextDay,
  readingsLabel,
  restartPlan,
  toggleDay,
  usePlanProgress,
} from "@/lib/plans-store";
import { t } from "@/lib/lang";

export const Route = createFileRoute("/more/plans/$id")({
  loader: ({ params }) => {
    const plan = planById(params.id);
    if (!plan) throw notFound();
    return { id: plan.id, name: plan.name, description: plan.description };
  },
  component: PlanPage,
});

function PlanPage() {
  const { id } = Route.useLoaderData();
  const plan = planById(id)!;
  const [progress] = usePlanProgress();
  const done = new Set(progress[id] ?? []);
  const next = nextDay(plan, progress);
  const first = next?.readings[0];

  return (
    <Page
      back={{ to: "/more", label: t("More", "Iba pa") }}
      title={plan.name}
      subtitle={t(
        `${plan.description} ${done.size} of ${plan.days.length} days done.`,
        `${plan.description} ${done.size} sa ${plan.days.length} araw ang tapos na.`,
      )}
    >
      {next && first && (
        <div className="card-surface mb-4 p-5">
          <p className="rubric">
            {t("Next · Day", "Susunod · Araw")} {next.day + 1}
          </p>
          <p className="mt-1 font-serif text-heading font-semibold">
            {readingsLabel(next.readings)}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/bible"
              search={{ book: first.book, ch: first.chapter }}
              onClick={() => beginPlan(id)}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground active:scale-[0.98]"
            >
              {t("Read", "Basahin")}
            </Link>
            <Btn variant="outline" onClick={() => finishDay(next)}>
              {t("Mark done", "Tapos na")}
            </Btn>
          </div>
        </div>
      )}
      <ul className="card-surface divide-y overflow-hidden">
        {plan.days.map((rs, i) => (
          <li key={i}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2">
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-primary"
                checked={done.has(i)}
                onChange={() => toggleDay(id, i)}
              />
              <span className="w-16 shrink-0 text-muted-foreground">
                {t("Day", "Araw")} {i + 1}
              </span>
              <span className={done.has(i) ? "text-muted-foreground line-through" : ""}>
                {readingsLabel(rs)}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {done.size > 0 && (
        <Btn variant="outline" className="mt-6 w-full" onClick={() => restartPlan(id)}>
          {t("Start this plan over", "Simulan muli ang planong ito")}
        </Btn>
      )}
    </Page>
  );
}
