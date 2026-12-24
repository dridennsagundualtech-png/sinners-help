import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Copy, Download, Share2 } from "@/components/icons";
import { Btn, List, Page, Section, Switch } from "@/components/app-ui";
import {
  countOf,
  hasChoices,
  isEmptyPhone,
  makeBackup,
  readBackup,
  restore,
  type Backup,
  type Counts,
} from "@/lib/backup";
import { LANG, LOCALE, t, type Lang } from "@/lib/lang";
import { dateKey } from "@/lib/liturgy";
import { isNative, scheduleReminders, updateWidget } from "@/lib/native";
import { saveFile, shareFile } from "@/lib/phone";
import type { Settings } from "@/lib/settings";
import { useAnyLocal, useLocal } from "@/lib/storage";
import { toast, undoToast } from "@/lib/toast";

export const Route = createFileRoute("/more/backup")({
  component: BackupPage,
});

/** "12 highlights", "3 notes": only what there is. */
function lines(c: Counts): string[] {
  const line = (n: number, one: string, many: string, tl: string) =>
    n ? [t(`${n} ${n === 1 ? one : many}`, `${n} ${tl}`)] : [];
  return [
    ...line(c.notes, "note", "notes", "tala"),
    ...line(c.highlights, "highlighted verse", "highlighted verses", "naka-highlight na talata"),
    ...line(c.bookmarks, "bookmark", "bookmarks", "bookmark"),
    ...line(c.intentions, "intention", "intentions", "intensyon"),
    ...line(c.days, "day of prayer", "days of prayer", "araw ng pananalangin"),
    ...line(c.planDays, "reading plan day", "reading plan days", "araw sa plano ng pagbasa"),
    ...line(c.questions, "question", "questions", "tanong"),
  ];
}

const niceDate = (iso: string) => new Date(iso).toLocaleDateString(LOCALE, { dateStyle: "long" });

function BackupPage() {
  return (
    <Page
      back={{ to: "/more", label: t("More", "Iba pa") }}
      title={t("Backup", "Backup")}
      subtitle={t(
        "What you save is kept only on this phone. Keep a copy in case it is lost, or to move to a new one.",
        "Sa teleponong ito lang naitatabi ang mga sine-save mo. Magtago ng kopya sakaling mawala ito, o para lumipat sa bagong telepono.",
      )}
    >
      <SaveCopy />
      <Restore />
    </Page>
  );
}

function SaveCopy() {
  const [last, setLast] = useLocal<string>("sc.backupAt", "");
  const [questions, setQuestions] = useState(false);
  const [busy, setBusy] = useState(false);
  useAnyLocal();
  const counts = countOf();
  const all = lines({ ...counts, questions: questions ? counts.questions : 0 });
  const name = `sinners-help-${dateKey(new Date())}.json`;

  const run = async (how: (name: string, text: string) => Promise<boolean | void>) => {
    setBusy(true);
    try {
      if ((await how(name, makeBackup(questions))) === false) return;
      setLast(new Date().toISOString());
      toast(t("Copy saved", "Na-save ang kopya"));
    } catch {
      toast(
        t("The copy could not be saved. Try again.", "Hindi na-save ang kopya. Subukang muli."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t("Save a copy", "Mag-save ng kopya")} className="mt-2">
      {all.length > 0 ? (
        <p>{all.join(" · ")}</p>
      ) : (
        <p className="text-muted-foreground">
          {t(
            "Only your settings so far. Notes, highlights, bookmarks, intentions, prayer days and reading plans will be added as you use the app.",
            "Mga setting mo pa lamang ang laman. Madaragdag ang mga tala, highlight, bookmark, intensyon, araw ng panalangin at plano ng pagbasa habang ginagamit mo ang app.",
          )}
        </p>
      )}
      {counts.questions > 0 && (
        <List className="mt-3">
          <Switch
            label={t("Ask Scripture questions too", "Isama ang mga tanong sa Kasulatan")}
            detail={t(`${counts.questions} on this phone`, `${counts.questions} sa teleponong ito`)}
            checked={questions}
            onChange={setQuestions}
          />
        </List>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Btn className="flex-1" disabled={busy} onClick={() => void run(saveFile)}>
          <Download className="size-5" aria-hidden /> {t("Save a copy", "I-save ang kopya")}
        </Btn>
        {isNative() && (
          <Btn
            variant="outline"
            className="flex-1"
            disabled={busy}
            onClick={() => void run(shareFile)}
          >
            <Share2 className="size-5" aria-hidden /> {t("Send a copy", "Ipadala ang kopya")}
          </Btn>
        )}
      </div>
      <p className="mt-3 text-small text-muted-foreground">
        {last ? t(`Last copy: ${niceDate(last)}. `, `Huling kopya: ${niceDate(last)}. `) : ""}
        {t(
          "Keep it outside this phone, for example in Google Drive or on a computer. Anyone who has the file can read your notes. Your ticks in the Confession guide are never copied.",
          "Itago ito sa labas ng teleponong ito, halimbawa sa Google Drive o sa computer. Mababasa ng sinumang may hawak ng file ang iyong mga tala. Hindi kailanman kinokopya ang mga tsek mo sa gabay sa Kumpisal.",
        )}
      </p>
    </Section>
  );
}

const PROBLEM = {
  "not-ours": t(
    "This file is not a copy from Sinner's Help. Look for one named sinners-help and a date.",
    "Hindi kopya mula sa Sinner's Help ang file na ito. Hanapin ang may pangalang sinners-help at petsa.",
  ),
  newer: t(
    "This copy was made by a newer version of the app. Update Sinner's Help, then try again.",
    "Ginawa ng mas bagong bersyon ng app ang kopyang ito. I-update ang Sinner's Help, saka subukang muli.",
  ),
  unread: t(
    "The file could not be opened. Try again, or choose another.",
    "Hindi mabuksan ang file. Subukang muli, o pumili ng iba.",
  ),
};

function Restore() {
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Backup | null>(null);
  const [problem, setProblem] = useState("");
  const [settings, setSettings] = useState(false);

  const open = async (file: File | undefined) => {
    if (!file) return;
    setFound(null);
    setProblem("");
    const text = await file.text().catch(() => null);
    if (text === null) return setProblem(PROBLEM.unread);
    const copy = readBackup(text);
    if (typeof copy === "string") return setProblem(PROBLEM[copy]);
    setSettings(hasChoices(copy) && isEmptyPhone());
    setFound(copy);
  };

  const add = (copy: Backup) => {
    const undo = restore(copy, settings);
    setFound(null);
    const refresh = () => {
      void updateWidget();
      void scheduleReminders();
    };
    refresh();
    // The language is read once when the app starts.
    const lang = (copy.data["sc.settings"] as Partial<Settings> | undefined)?.lang as
      Lang | undefined;
    if (settings && lang && lang !== LANG) {
      window.location.reload();
      return;
    }
    undoToast(t("Added to this phone", "Naidagdag sa teleponong ito"), () => {
      undo();
      refresh();
    });
  };

  const what = found ? lines(countOf(found.data)) : [];
  return (
    <Section title={t("Restore a copy", "Ibalik ang kopya")}>
      <p>
        {t(
          "What is in the copy is added to this phone. Nothing here is deleted.",
          "Idaragdag sa teleponong ito ang laman ng kopya. Walang mabubura rito.",
        )}
      </p>
      {/* No file type is asked for: some phones would grey the copy out. */}
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label={t("Choose a copy", "Pumili ng kopya")}
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!found && (
        <Btn variant="outline" className="mt-4 w-full" onClick={() => input.current?.click()}>
          <Copy className="size-5" aria-hidden /> {t("Choose a copy", "Pumili ng kopya")}
        </Btn>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-rubric">
          {problem}
        </p>
      )}
      {found && (
        <div className="card-surface mt-4 p-4">
          <p className="font-semibold">
            {found.savedAt
              ? t(`Copy from ${niceDate(found.savedAt)}`, `Kopya noong ${niceDate(found.savedAt)}`)
              : t("This copy", "Ang kopyang ito")}
          </p>
          <p className="mt-1">
            {what.length > 0 ? what.join(" · ") : t("Only settings", "Mga setting lamang")}
          </p>
          {hasChoices(found) && (
            <div className="-mx-4 mt-2 border-y">
              <Switch
                label={t("Use its settings too", "Gamitin din ang mga setting nito")}
                detail={t(
                  "Language, text size, theme, Bible, plan of life and reminders",
                  "Wika, laki ng teksto, tema, Bibliya, plano ng buhay at mga paalala",
                )}
                checked={settings}
                onChange={setSettings}
              />
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <Btn
              className="flex-1"
              disabled={what.length === 0 && !settings}
              onClick={() => add(found)}
            >
              {t("Add to this phone", "Idagdag sa teleponong ito")}
            </Btn>
            <Btn variant="outline" onClick={() => setFound(null)}>
              {t("Cancel", "Kanselahin")}
            </Btn>
          </div>
        </div>
      )}
    </Section>
  );
}
