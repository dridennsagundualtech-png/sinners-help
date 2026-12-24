import { useEffect } from "react";
import { dateKey } from "./liturgy";
import { isNative } from "./native";
import { dueReminders, type ReminderId } from "./reminders";
import type { Settings } from "./settings";
import { readLocal, writeLocal } from "./storage";
import { practicesOn } from "./streak";
import { toast } from "./toast";
import { getToday } from "./today";

const KEY = "sc.reminded";

/** In a browser, shows each reminder once a day while the app is open (no server needed). */
export function useReminder(settings: Settings) {
  const wanted = JSON.stringify([settings.reminder, settings.alarms, settings.calendar]);
  useEffect(() => {
    if (isNative()) return; // the Android app schedules real notifications instead
    const check = () => {
      const now = new Date();
      const saved = readLocal<Partial<Record<ReminderId, string>> | string>(KEY, {});
      const shown = typeof saved === "string" ? { daily: saved } : saved;
      const due = dueReminders(settings, now, shown, practicesOn(now));
      const last = due[due.length - 1];
      if (!last) return;
      const today = dateKey(now);
      writeLocal(KEY, { ...shown, ...Object.fromEntries(due.map((r) => [r.id, today])) });
      const { title, body } = last.message(getToday(now, settings.calendar));
      if (typeof Notification !== "undefined" && Notification.permission === "granted")
        new Notification(title, { body, icon: "/favicon.ico" });
      else toast(`${title}. ${body}`);
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
}
