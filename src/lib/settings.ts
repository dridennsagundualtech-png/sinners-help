import { useLocal } from "./storage";
import { DEFAULT_PLAN, type PracticeId } from "@/data/practices";
import { DEFAULT_CALENDAR, type CalendarOptions } from "./calendar";
import { t, type Lang } from "./lang";

/** Read-aloud voice for English: natural voices to download, or the phone's own. */
export type VoiceId = "grace" | "gabriel" | "alan" | "phone";
/** The natural voices (voice-packs.ts). */
export type NeuralVoice = Exclude<VoiceId, "phone">;

/** Reminders beside the daily one (lib/reminders.ts). */
export type AlarmId = "angelus" | "mercy" | "rosary" | "night";

export interface Settings {
  /** App language. Changing it reloads the app (see lang.ts). */
  lang: Lang;
  voice: VoiceId;
  /** "phone" follows the phone's own light or dark. */
  theme: "light" | "dark" | "phone";
  textScale: number;
  /** Daily reminder "HH:MM", or "" for off. */
  reminder: string;
  /** The other reminders, "HH:MM" each; missing or "" is off. */
  alarms: Partial<Record<AlarmId, string>>;
  /** "any": one practice counts as a day of prayer. "full": every practice in the plan. */
  goal: "any" | "full";
  voiceRate: number;
  plan: PracticeId[];
  calendar: CalendarOptions;
  /** Keep the screen on while praying and reading (lib/awake.ts). */
  stayAwake: boolean;
}

export const TEXT_SCALES = [1, 1.15, 1.3, 1.5, 1.75];
const TEXT_SIZES = t(
  ["Normal", "Large", "Larger", "Extra large", "Huge"],
  ["Karaniwan", "Malaki", "Mas malaki", "Napakalaki", "Pinakamalaki"],
);
export const textSizeName = (scale: number) =>
  TEXT_SIZES[Math.max(0, TEXT_SCALES.indexOf(scale))] ?? "";
export const DEFAULT_SETTINGS: Settings = {
  lang: "en",
  voice: "grace",
  theme: "light",
  textScale: 1,
  reminder: "",
  alarms: {},
  goal: "any",
  voiceRate: 0.9,
  plan: DEFAULT_PLAN,
  calendar: DEFAULT_CALENDAR,
  stayAwake: true,
};
export const SETTINGS_KEY = "sc.settings";

/** Bella (removed: too slow on phones) becomes Grace; anything unknown falls back to Grace. */
export function normalizeVoice(v: unknown): VoiceId {
  return v === "gabriel" || v === "alan" || v === "phone" ? v : "grace";
}

export function useSettings() {
  const [s, set] = useLocal<Partial<Settings>>(SETTINGS_KEY, DEFAULT_SETTINGS);
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...s,
    voice: normalizeVoice(s.voice),
    calendar: { ...DEFAULT_CALENDAR, ...s.calendar },
  };
  const update = (patch: Partial<Settings>) =>
    set((p) => ({ ...DEFAULT_SETTINGS, ...p, ...patch }));
  const bumpText = (dir: 1 | -1) => {
    const i = TEXT_SCALES.indexOf(settings.textScale);
    const n = Math.max(0, Math.min(TEXT_SCALES.length - 1, (i < 0 ? 0 : i) + dir));
    update({ textScale: TEXT_SCALES[n] ?? 1 });
  };
  return { settings, update, bumpText };
}
