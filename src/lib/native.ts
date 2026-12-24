/**
 * Phone-only features of the Android app. Every function is a no-op in a browser.
 * - tick(): a light vibration per bead
 * - shareNative(): the Android share sheet
 * - reminder notifications: the day's Mass and verse, and times of prayer (scheduled ahead, offline)
 * - home-screen widget data ("widget.days", read by TodayWidget.java)
 * - links from the widget and notifications into the app
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { getToday } from "./today";
import { readLocal } from "./storage";
import { DEFAULT_SETTINGS, SETTINGS_KEY, type Settings } from "./settings";
import { dateKey } from "./liturgy";
import { closeTopLayer } from "./back";
import { REMINDER_IDS, plannedReminders } from "./reminders";
import { practicesOn } from "./streak";
import { checkDay } from "./now";
import { rankText, seasonName } from "./mass-day";
import { t as tr } from "./lang";

export const isNative = () => Capacitor.isNativePlatform();

interface WidgetBridge {
  refresh(): Promise<void>;
}
const WidgetBridge = registerPlugin<WidgetBridge>("WidgetBridge");

const settingsNow = (): Settings => {
  const s = readLocal<Partial<Settings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SETTINGS, ...s, calendar: { ...DEFAULT_SETTINGS.calendar, ...s.calendar } };
};

export function tick() {
  if (!isNative()) return;
  void import("@capacitor/haptics")
    .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
    .catch(() => undefined);
}

export async function shareNative(text: string): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const { Share } = await import("@capacitor/share");
    await Share.share({ text, dialogTitle: tr("Share", "Ibahagi") });
  } catch {
    /* closed by the user */
  }
  return true;
}

const WIDGET_DAYS = 120;

/** Writes the next months of Today content for the home-screen widget. */
export async function updateWidget() {
  if (!isNative()) return;
  const { Preferences } = await import("@capacitor/preferences");
  const { calendar } = settingsNow();
  const days: Record<string, unknown> = {};
  const start = new Date();
  for (let i = 0; i < WIDGET_DAYS; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const t = getToday(d, calendar);
    days[dateKey(d)] = {
      title: t.mass.title,
      meta: `${t.mass.rankLabel === "Weekday" ? seasonName(t.season) : rankText(t.mass.rankLabel)} · ${t.colorName}`,
      color: t.color,
      verse: t.verse.text,
      ref: t.verse.ref,
      mysteries: t.mysteries.name,
      rosaryLabel: tr("Rosary", "Rosaryo"),
      date: t.dateLabel,
    };
  }
  await Preferences.set({ key: "widget.days", value: JSON.stringify(days) });
  await WidgetBridge.refresh().catch(() => undefined);
}

type ReminderState = "on" | "off" | "denied";
let scheduled = "";
let scheduling: Promise<unknown> = Promise.resolve();
/** Schedules the reminders of Settings for the next two months (lib/reminders.ts), one call at a time. */
export function scheduleReminders(ask = false): Promise<ReminderState> {
  if (!isNative()) return Promise.resolve("off");
  const next = scheduling.then(() => schedule(ask));
  scheduling = next.catch(() => undefined);
  return next;
}

async function schedule(ask: boolean): Promise<ReminderState> {
  const now = new Date();
  const settings = settingsNow();
  const planned = plannedReminders(settings, now, practicesOn(now));
  // Coming back to the app on the same day changes nothing: leave them as they are.
  const same = JSON.stringify(planned);
  if (!ask && planned.length && same === scheduled) return "on";
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  scheduled = "";
  await LocalNotifications.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) }).catch(
    () => undefined,
  );
  if (!planned.length) return "off";
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted" && ask) perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") return "denied";
  await LocalNotifications.createChannel({
    id: "daily",
    name: tr("Reminders", "Mga paalala"),
    description: tr("Today's Mass and times of prayer", "Ang Misa ngayon at mga oras ng dasal"),
    importance: 3,
  }).catch(() => undefined);
  // Without the phone's permission for exact alarms, asking for them opens its settings screen
  // each time. A reminder a few minutes late is better.
  const exact = await LocalNotifications.checkExactNotificationSetting()
    .then((r) => r.exact_alarm === "granted")
    .catch(() => false);
  await LocalNotifications.schedule({
    notifications: planned.map((p) => ({
      id: p.id,
      channelId: "daily",
      title: p.title,
      body: p.body,
      ...(p.more ? { largeBody: p.more, summaryText: p.summary } : {}),
      isExactNotification: exact,
      schedule: { at: p.at, allowWhileIdle: true },
      smallIcon: "ic_stat_cross",
      extra: { route: p.route },
    })),
  });
  scheduled = same;
  return "on";
}

async function syncStatusBar() {
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    const dark = document.documentElement.classList.contains("dark");
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
  } catch {
    /* not available */
  }
}

let started = false;
/** Called once when the app opens. `navigate` opens a screen from a widget or notification tap. */
export async function startNative(navigate: (to: string) => void) {
  if (!isNative() || started) return;
  started = true;
  const routeFor = (url: string) => {
    const host = url.replace(/^[a-z.]+:\/\//, "").replace(/\/.*$/, "");
    return host === "rosary" ? "/rosary" : host === "mass" ? "/mass" : "/";
  };
  const { App } = await import("@capacitor/app");
  App.addListener("appUrlOpen", ({ url }) => navigate(routeFor(url))).catch(() => undefined);
  const launch = await App.getLaunchUrl().catch(() => undefined);
  if (launch?.url) navigate(routeFor(launch.url));
  // Back button: close an open panel, else go back, or leave the app from a main tab.
  App.addListener("backButton", ({ canGoBack }) => {
    if (closeTopLayer()) return;
    const [path = "/", search] = (window.location.hash.replace(/^#/, "") || "/").split("?");
    const tab =
      ["/", "/bible", "/rosary", "/prayers", "/more"].includes(path) &&
      !new URLSearchParams(search).has("book");
    if (tab) void App.minimizeApp();
    else if (canGoBack) window.history.back();
    else navigate("/");
  }).catch(() => undefined);
  // Every return to the app tops up the widget days and the reminders.
  App.addListener("resume", () => {
    checkDay();
    void updateWidget();
    void scheduleReminders();
  }).catch(() => undefined);

  const { LocalNotifications } = await import("@capacitor/local-notifications");
  LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const route = (a.notification.extra as { route?: string } | undefined)?.route;
    if (route) navigate(route);
  }).catch(() => undefined);

  // A prayer already prayed is not asked for again today.
  let ticked: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener("sc-prayed", () => {
    clearTimeout(ticked);
    ticked = setTimeout(() => void scheduleReminders(), 800);
  });
  void syncStatusBar();
  new MutationObserver(() => void syncStatusBar()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  await updateWidget();
  await scheduleReminders();
}
