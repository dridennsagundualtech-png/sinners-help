import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "@/components/icons";
import { IconBtn, Page, Section } from "@/components/app-ui";
import { IntentionsBox } from "@/components/intentions-box";
import { useIntentions, type Intention } from "@/lib/intentions";
import { deleteWithUndo } from "@/lib/undo";
import { t } from "@/lib/lang";

export const Route = createFileRoute("/more/intentions")({
  component: IntentionsPage,
});

function IntentionsPage() {
  const [list, setList] = useIntentions();
  const answer = (id: string, answered: boolean) =>
    setList((l) => l.map((x) => (x.id === id ? { ...x, answered } : x)));
  const open = list.filter((i) => !i.answered);
  const answered = list.filter((i) => i.answered);
  return (
    <Page
      back={{ to: "/more", label: t("More", "Iba pa") }}
      title={t("Prayer intentions", "Mga intensyon sa dasal")}
      subtitle={t(
        "Private to this phone. Tick an intention when it's answered, and give thanks.",
        "Pribado sa teleponong ito. Lagyan ng tsek ang intensyong natugunan na, at magpasalamat.",
      )}
    >
      <IntentionsBox full />
      {open.length > 0 && <Rows list={open} onAnswer={answer} />}
      {answered.length > 0 && (
        <Section title={t("Answered", "Natugunan na")}>
          <Rows list={answered} onAnswer={answer} />
        </Section>
      )}
    </Page>
  );
}

function Rows({
  list,
  onAnswer,
}: {
  list: Intention[];
  onAnswer: (id: string, answered: boolean) => void;
}) {
  return (
    <ul className="card-surface divide-y overflow-hidden">
      {list.map((i) => (
        <li key={i.id} className="flex items-center gap-2 py-1 pl-4 pr-1">
          <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-primary"
              checked={!!i.answered}
              onChange={(e) => onAnswer(i.id, e.target.checked)}
            />
            <span className={`min-w-0 ${i.answered ? "text-muted-foreground" : ""}`}>{i.text}</span>
          </label>
          <IconBtn
            label={t(`Delete ${i.text}`, `Burahin ang ${i.text}`)}
            onClick={() =>
              deleteWithUndo(
                "sc.intentions",
                (id) => id === i.id,
                t("Intention deleted", "Nabura ang intensyon"),
              )
            }
            className="shrink-0"
          >
            <Trash2 className="size-5" aria-hidden />
          </IconBtn>
        </li>
      ))}
    </ul>
  );
}
