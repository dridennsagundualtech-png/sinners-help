import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { BeadPrayer } from "@/components/bead-prayer";
import { IconBtn, Page } from "@/components/app-ui";
import { RotateCcw } from "@/components/icons";
import { chapletSteps } from "@/lib/steps";
import { dateKey } from "@/lib/liturgy";
import { parseDay, useToday } from "@/lib/now";
import { useLocal } from "@/lib/storage";
import { isOver, type Begun } from "@/lib/unfinished";
import { undoToast } from "@/lib/toast";
import { t } from "@/lib/lang";

export const Route = createFileRoute("/prayers/chaplet")({
  component: ChapletPage,
});

function ChapletPage() {
  const steps = useMemo(() => chapletSteps(), []);
  const [saved, setSaved] = useLocal<number>("sc.chaplet", 0);
  const [begun, setBegun] = useLocal<Begun | null>("sc.chapletBegun", null);
  const today = dateKey(useToday());
  const finished = saved >= steps.length;
  // Without a date (saved by an older version) only a finished one starts over.
  const index = (begun ? isOver(begun, today, finished) : finished) ? 0 : saved;
  const setIndex = (i: number) => {
    setSaved(i);
    setBegun({ day: index === 0 || i === 0 ? today : (begun?.day ?? today), at: Date.now() });
  };
  return (
    <Page
      back={{ to: "/prayers", label: t("Prayers", "Mga Dasal") }}
      compact
      title={t("Divine Mercy Chaplet", "Koronilya ng Banal na Awa")}
      action={
        index > 0 && (
          <IconBtn
            label={t("Start over", "Magsimula muli")}
            onClick={() => {
              setIndex(0);
              undoToast(t("Chaplet started over", "Inulit ang Koronilya"), () => {
                setSaved(saved);
                setBegun(begun);
              });
            }}
            className="shrink-0"
          >
            <RotateCcw className="size-5" aria-hidden />
          </IconBtn>
        )
      }
    >
      <BeadPrayer
        steps={steps}
        index={Math.min(index, steps.length)}
        onIndex={setIndex}
        doneLabel={t("Chaplet prayed", "Nadasal na ang Koronilya")}
        pathItem="chaplet"
        day={parseDay(begun && index > 0 ? begun.day : today)}
        shareMessage={t(
          "I prayed the Divine Mercy Chaplet today. Jesus, I trust in You.",
          "Nadasal ko ngayon ang Koronilya ng Banal na Awa. Hesus, nananalig ako sa Iyo.",
        )}
      />
    </Page>
  );
}
