/**
 * The reminders a person can turn on in Settings: what each says and when. native.ts schedules
 * them on Android; reminder.ts shows them in a browser while the app is open.
 */
import type { PracticeId } from "@/data/practices";
import { dateKey } from "./liturgy";
import { t } from "./lang";
import { seasonName } from "./mass-day";
import type { AlarmId, Settings } from "./settings";
import { getToday, type TodayContent } from "./today";

export type ReminderId = "daily" | AlarmId;

interface Message {
  title: string;
  body: string;
  /** Shown when the notification is opened out. */
  more?: string;
  route: string;
}
export interface Reminder {
  id: ReminderId;
  name: string;
  detail: string;
  /** The time it starts with. */
  time: string;
  /** Not sent on a day when this practice is already ticked. */
  practice?: PracticeId;
  message: (today: TodayContent) => Message;
}

/** The Regina Caeli takes the Angelus's place from Easter Sunday to Pentecost. */
export const isReginaCaeli = (today: TodayContent) =>
  today.season === "Easter Time" || today.mass.code === "EW01-0Sun";

export const REMINDERS: Reminder[] = [
  {
    id: "daily",
    name: t("Today's Mass and verse", "Ang Misa at talata ngayon"),
    detail: t(
      "What the Mass is about, to begin the day",
      "Kung tungkol saan ang Misa, sa simula ng araw",
    ),
    time: "07:00",
    message: (d) => ({
      title: d.mass.title,
      body: `“${d.verse.text}” ${d.verse.ref}`,
      more: `${d.mass.about}\n\n“${d.verse.text}” ${d.verse.ref}\n\n${t("Rosary", "Rosaryo")}: ${d.mysteries.name}`,
      route: "/",
    }),
  },
  {
    id: "angelus",
    name: t("The Angelus", "Ang Orasyon"),
    detail: t(
      "At noon. The Regina Caeli in Easter Time",
      "Sa tanghali. Regina Caeli sa Pasko ng Pagkabuhay",
    ),
    time: "12:00",
    practice: "angelus",
    message: (d) =>
      isReginaCaeli(d)
        ? {
            title: "Regina Caeli",
            body: t("Queen of Heaven, rejoice, alleluia.", "Reyna ng Langit, matuwa ka, aleluya."),
            route: "/prayers/regina-caeli",
          }
        : {
            title: t("The Angelus", "Ang Orasyon"),
            body: t(
              "The Angel of the Lord declared unto Mary.",
              "Binati ng Anghel ng Panginoon si Maria.",
            ),
            route: "/prayers/angelus",
          },
  },
  {
    id: "mercy",
    name: t("The hour of mercy", "Ang oras ng awa"),
    detail: t("At three, when Jesus died on the cross", "Alas-tres, nang mamatay si Hesus sa krus"),
    time: "15:00",
    practice: "chaplet",
    message: () => ({
      title: t("The hour of mercy", "Ang oras ng awa"),
      body: t(
        "Jesus, I trust in you. Pray the Divine Mercy Chaplet.",
        "Hesus, nananalig ako sa Iyo. Dasalin ang Chaplet ng Banal na Awa.",
      ),
      route: "/prayers/chaplet",
    }),
  },
  {
    id: "rosary",
    name: t("The Holy Rosary", "Ang Santo Rosaryo"),
    detail: t("With the mysteries of the day", "Kasama ang mga misteryo ng araw"),
    time: "19:00",
    practice: "rosary",
    message: (d) => ({
      title: t("The Holy Rosary", "Ang Santo Rosaryo"),
      body: t(`Today: the ${d.mysteries.name}.`, `Ngayon: ang ${d.mysteries.name}.`),
      route: "/rosary",
    }),
  },
  {
    id: "night",
    name: t("Night examination", "Pagsusuri sa gabi"),
    detail: t(
      "Three minutes with God before sleep",
      "Tatlong minuto kasama ang Diyos bago matulog",
    ),
    time: "21:30",
    practice: "exam",
    message: () => ({
      title: t("Night examination", "Pagsusuri sa gabi"),
      body: t("Look back on the day with God.", "Balikan ang araw kasama ang Diyos."),
      route: "/prayers/examen",
    }),
  },
];

/** The time a reminder is set for, or "" when off. */
export const timeOf = (s: Settings, id: ReminderId) =>
  id === "daily" ? s.reminder : (s.alarms[id] ?? "");
/** The change to Settings that sets a reminder's time ("" for off). */
export const setTimeOf = (s: Settings, id: ReminderId, time: string): Partial<Settings> =>
  id === "daily" ? { reminder: time } : { alarms: { ...s.alarms, [id]: time } };

export const REMINDER_DAYS = 60;
/** Five reminders for sixty days: under Android's limit of 500 waiting alarms. */
const firstId = (r: Reminder) => (REMINDERS.indexOf(r) + 1) * 1000;
export const REMINDER_IDS = REMINDERS.flatMap((r) =>
  Array.from({ length: REMINDER_DAYS }, (_, i) => firstId(r) + i),
);

export interface Planned extends Message {
  id: number;
  at: Date;
  summary: string;
}
/** Every notification to come, from now. `done`: the practices already ticked today. */
export function plannedReminders(s: Settings, now: Date, done: string[]): Planned[] {
  const on = REMINDERS.filter((r) => timeOf(s, r.id));
  if (!on.length) return [];
  const out: Planned[] = [];
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const today = getToday(day, s.calendar);
    for (const r of on) {
      const [h = 0, m = 0] = timeOf(s, r.id).split(":").map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (at.getTime() <= now.getTime() + 30_000) continue;
      if (i === 0 && r.practice && done.includes(r.practice)) continue;
      out.push({
        ...r.message(today),
        id: firstId(r) + i,
        at,
        summary: r.id === "daily" ? (today.notes[0] ?? seasonName(today.season)) : "",
      });
    }
  }
  return out;
}

/** In a browser: the reminders whose time has come today and that were not shown yet. */
export function dueReminders(
  s: Settings,
  now: Date,
  shown: Partial<Record<ReminderId, string>>,
  done: string[],
): Reminder[] {
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return REMINDERS.filter((r) => {
    const time = timeOf(s, r.id);
    if (!time || hm < time || shown[r.id] === dateKey(now)) return false;
    return !(r.practice && done.includes(r.practice));
  });
}
