import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Languages, Volume2 } from "@/components/icons";
import { Fragment, useEffect, useState } from "react";
import { Btn, Choice, Fold, List, Page, Switch } from "@/components/app-ui";
import { VoiceDownload } from "@/components/voice-download";
import { ThemeChoices } from "@/components/welcome";
import { checkPacks, packOf, useVoicePacks } from "@/lib/voice-packs";
import { AskScriptureSettings } from "@/components/ask-scripture-settings";
import {
  TEXT_SCALES,
  textSizeName,
  useSettings,
  type Settings,
  type VoiceId,
} from "@/lib/settings";
import { TRANSLATIONS, useTranslation, type TranslationId } from "@/data/bible";
import { ETHIOPIC_NAME } from "@/data/ethiopic";
import { isNative, scheduleReminders, updateWidget } from "@/lib/native";
import { LANG, setLang, t, type Lang } from "@/lib/lang";
import { REMINDERS, setTimeOf, timeOf, type Reminder } from "@/lib/reminders";
import { openVoiceInstall, prepareVoice, speak, stopSpeaking, useVoiceSpeed } from "@/lib/speech";

const GROUPS = ["language", "look", "bible", "reminders", "voice", "calendar"] as const;
type Group = (typeof GROUPS)[number];

export const Route = createFileRoute("/more/settings")({
  // ?open=bible opens that group; the page keeps it in its address, so Back finds it open.
  validateSearch: (s: Record<string, unknown>): { open?: Group } => {
    const open = GROUPS.find((g) => g === s["open"]);
    return open ? { open } : {};
  },
  component: SettingsPage,
});

const VOICES: { id: VoiceId; name: string; about: string }[] = [
  {
    id: "grace",
    name: t("Grace · female", "Grace · babae"),
    about: t(
      "Warm and natural, and fast on any phone.",
      "Malambing at natural, at mabilis sa kahit anong telepono.",
    ),
  },
  {
    id: "gabriel",
    name: t("Gabriel · male", "Gabriel · lalaki"),
    about: t(
      "Calm and natural, and fast on any phone.",
      "Mahinahon at natural, at mabilis sa kahit anong telepono.",
    ),
  },
  {
    id: "alan",
    name: t("Alan · male, British", "Alan · lalaki, British"),
    about: t("A lighter British voice.", "Mas magaang na boses na British."),
  },
  {
    id: "phone",
    name: t("Phone's voice", "Boses ng telepono"),
    about: t(
      "The text-to-speech voice installed on your phone.",
      "Ang text-to-speech na boses na naka-install sa iyong telepono.",
    ),
  },
];

const SAMPLE =
  "Come to me, all you that labour, and are burdened, and I will refresh you. Take up my yoke upon you, and learn of me, because I am meek, and humble of heart: and you shall find rest to your souls. For my yoke is sweet and my burden light. Matthew 11:28 to 30.";

/** How a neural voice runs on this phone, from the speed measured when it last spoke. */
function speedNote(rtf: number | undefined): string {
  if (!rtf)
    return t(
      "Tap Try the voice to check how it runs on this phone.",
      "Pindutin ang Subukan ang boses para malaman kung paano ito tumatakbo sa teleponong ito.",
    );
  const x = rtf.toFixed(1);
  if (rtf < 0.9)
    return t(
      `On this phone: smooth. 1 second of speech takes ${x} s to make.`,
      `Sa teleponong ito: tuloy-tuloy. ${x} segundo ang paggawa ng 1 segundong boses.`,
    );
  if (rtf < 1.3)
    return t(
      `On this phone: waits a few seconds before starting and may pause in long readings (${x} s per second of speech).`,
      `Sa teleponong ito: naghihintay nang ilang segundo bago magsimula at maaaring huminto sa mahahabang pagbasa (${x} s bawat segundong boses).`,
    );
  return t(
    `On this phone: too slow for long readings, so expect pauses (${x} s per second of speech).`,
    `Sa teleponong ito: masyadong mabagal para sa mahahabang pagbasa, kaya may mga hinto (${x} s bawat segundong boses).`,
  );
}

function ReminderRow({
  reminder: r,
  time,
  onTime,
}: {
  reminder: Reminder;
  time: string;
  onTime: (time: string) => void;
}) {
  // The time last chosen, for turning it off and on again.
  const [last, setLast] = useState(time || r.time);
  return (
    <div>
      <Switch
        label={r.name}
        detail={r.detail}
        checked={!!time}
        onChange={(on) => onTime(on ? last : "")}
      />
      {time && (
        <div className="px-4 pb-4">
          <input
            type="time"
            value={time}
            onChange={(e) => {
              if (!e.target.value) return;
              setLast(e.target.value);
              onTime(e.target.value);
            }}
            className="min-h-12 w-full rounded-xl border border-control bg-background px-4"
            aria-label={t(`Time: ${r.name}`, `Oras: ${r.name}`)}
          />
        </div>
      )}
    </div>
  );
}

function SettingsPage() {
  const { open } = Route.useSearch();
  const navigate = useNavigate();
  const fold = (id: Group) => ({
    open: open === id,
    onToggle: () =>
      void navigate({
        to: "/more/settings",
        search: open === id ? {} : { open: id },
        replace: true,
        resetScroll: false,
      }),
  });
  const { settings, update } = useSettings();
  const [tr, setTr] = useTranslation();
  const [reminderState, setReminderState] = useState<string>("");
  const packs = useVoicePacks();
  const [voiceSpeed] = useVoiceSpeed();
  const native = isNative();
  useEffect(() => {
    void checkPacks();
    return () => stopSpeaking();
  }, []);

  const pickLang = (lang: Lang) => {
    if (lang === LANG) return;
    stopSpeaking();
    setLang(lang);
  };
  const setVoice = (voice: VoiceId) => {
    update({ voice });
    prepareVoice(voice);
  };
  const setReminder = async (patch: Partial<Settings>) => {
    update(patch);
    await new Promise((r) => setTimeout(r, 0));
    const r = await scheduleReminders(true);
    setReminderState(
      r === "denied"
        ? t(
            "Notifications are blocked. Allow them for Sinner's Help in your phone's settings.",
            "Naka-block ang mga notification. Payagan ang mga ito para sa Sinner's Help sa settings ng iyong telepono.",
          )
        : "",
    );
  };
  const setCalendar = (patch: Partial<Settings["calendar"]>) => {
    update({ calendar: { ...settings.calendar, ...patch } });
    setTimeout(() => {
      void updateWidget();
      void scheduleReminders();
    }, 0);
  };
  const voiceReady = (id: VoiceId) => id === "phone" || packs[packOf(id)].kind === "ready";

  const on = REMINDERS.filter((r) => timeOf(settings, r.id)).length;
  const themeName = {
    light: t("Light", "Maliwanag"),
    dark: t("Dark", "Madilim"),
    phone: t("Same as the phone", "Gaya ng telepono"),
  }[settings.theme];
  const sundays = Object.values(settings.calendar).filter(Boolean).length;
  const [credits, setCredits] = useState(false);

  return (
    <Page back={{ to: "/more", label: t("More", "Iba pa") }} title={t("Settings", "Mga Setting")}>
      <div className="border-t">
        <Fold
          title={t("Language", "Wika")}
          value={settings.lang === "tl" ? "Tagalog" : "English"}
          {...fold("language")}
        >
          <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
            {(
              [
                ["en", "English"],
                ["tl", "Tagalog"],
              ] as const
            ).map(([id, name]) => (
              <Choice
                key={id}
                active={settings.lang === id}
                onClick={() => pickLang(id)}
                className="justify-center"
              >
                <Languages className="size-5" aria-hidden /> {name}
              </Choice>
            ))}
          </div>
          <p className="mt-3 text-small text-muted-foreground">
            {t(
              "Menus, prayers, the Rosary and guides change language. The Bible and Mass readings stay in English.",
              "Magbabago ang wika ng mga menu, dasal, Rosaryo at gabay. Mananatiling Ingles ang Bibliya at mga pagbasa sa Misa.",
            )}
          </p>
        </Fold>
        <Fold
          title={t("Text and theme", "Teksto at tema")}
          value={`${textSizeName(settings.textScale)} · ${themeName}`}
          {...fold("look")}
        >
          <h3 className="mb-1 font-semibold">{t("Text size", "Laki ng teksto")}</h3>
          <p className="mb-3 text-muted-foreground">
            {t(
              "Makes every word in the app bigger and easier to read.",
              "Pinalalaki ang bawat salita sa app para mas madaling basahin.",
            )}
          </p>
          <div className="grid gap-2">
            {TEXT_SCALES.map((s) => (
              <Choice
                key={s}
                active={settings.textScale === s}
                onClick={() => update({ textScale: s })}
                className="justify-between"
              >
                <span>{textSizeName(s)}</span>
                <span className="font-serif font-medium" style={{ fontSize: `${17 * s}px` }}>
                  Aa
                </span>
              </Choice>
            ))}
          </div>
          <p className="scripture mt-4">In the beginning God created heaven, and earth.</p>
          <h3 className="mb-3 mt-7 font-semibold">{t("Theme", "Tema")}</h3>
          <ThemeChoices />
          <List className="mt-6">
            <Switch
              label={t("Keep the screen on", "Panatilihing bukas ang screen")}
              detail={t(
                "While praying the Rosary or chaplet and reading the Mass or the Bible. It turns off after ten minutes without a touch.",
                "Habang nagdarasal ng Rosaryo o chaplet at nagbabasa ng Misa o Bibliya. Namamatay ito pagkalipas ng sampung minutong walang pindot.",
              )}
              checked={settings.stayAwake}
              onChange={(stayAwake) => update({ stayAwake })}
            />
          </List>
        </Fold>
        <Fold title={t("Bible", "Bibliya")} value={TRANSLATIONS[tr].name} {...fold("bible")}>
          <div className="grid gap-2">
            {(Object.keys(TRANSLATIONS) as TranslationId[]).map((id) => (
              <Choice
                key={id}
                active={tr === id}
                onClick={() => setTr(id)}
                className="flex-col items-start py-3 text-left"
              >
                <span>
                  {TRANSLATIONS[id].name} {t("(Catholic)", "(Katoliko)")}
                </span>
                <span className="text-small font-normal text-muted-foreground">
                  {TRANSLATIONS[id].about}
                </span>
              </Choice>
            ))}
            <Link
              to="/more/ethiopic"
              className="flex min-h-12 flex-col items-start rounded-xl border border-dashed border-control px-4 py-3 text-left"
            >
              <span className="font-semibold">{ETHIOPIC_NAME}</span>
              <span className="text-small text-muted-foreground">
                {t(
                  "Reference only: opens a separate reader. It is never the app's Bible and is never used for readings, the Rosary, search or Ask Scripture.",
                  "Sanggunian lamang: nagbubukas ng hiwalay na pambasa. Hindi ito kailanman ang Bibliya ng app at hindi ginagamit sa mga pagbasa, Rosaryo, paghahanap o Magtanong sa Kasulatan.",
                )}
              </span>
            </Link>
          </div>
          <p className="mt-3 text-small text-muted-foreground">
            {t(
              "Used for the Bible, the Mass readings and the Rosary verses. The widget and reminders always use the Douay-Rheims.",
              "Ginagamit para sa Bibliya, mga pagbasa sa Misa at mga talata sa Rosaryo. Laging Douay-Rheims ang gamit ng widget at mga paalala.",
            )}
          </p>
        </Fold>
        <Fold
          title={t("Reminders", "Mga paalala")}
          value={on ? t(`${on} on`, `${on} ang naka-on`) : t("Off", "Naka-off")}
          {...fold("reminders")}
        >
          <p className="mb-3 text-muted-foreground">
            {native
              ? t(
                  "Notifications that work without internet. A prayer you have already ticked today is not asked for again.",
                  "Mga notification na gumagana kahit walang internet. Hindi na ipaaalala ang dasal na natsekan mo na ngayon.",
                )
              : t(
                  "In the Android app these are notifications. In a browser they appear only while the app is open.",
                  "Sa Android app, mga notification ang mga ito. Sa browser, lumalabas lang ang mga ito habang bukas ang app.",
                )}
          </p>
          <List>
            {REMINDERS.map((r) => (
              <ReminderRow
                key={r.id}
                reminder={r}
                time={timeOf(settings, r.id)}
                onTime={(time) => void setReminder(setTimeOf(settings, r.id, time))}
              />
            ))}
          </List>
          {reminderState && (
            <p role="alert" className="mt-3 text-rubric">
              {reminderState}
            </p>
          )}
        </Fold>
        <Fold
          title={t("Reading voice", "Boses sa pagbasa")}
          value={VOICES.find((v) => v.id === (native ? settings.voice : "phone"))?.name}
          {...fold("voice")}
        >
          <p className="mb-3 text-muted-foreground">
            {native
              ? t(
                  "For English (the Bible, Mass readings and English prayers). Works without internet.",
                  "Para sa Ingles (ang Bibliya, mga pagbasa sa Misa at mga dasal sa Ingles). Gumagana kahit walang internet.",
                )
              : t(
                  "The natural voices are in the Android app. In a browser, your device's voice is used.",
                  "Nasa Android app ang mga natural na boses. Sa browser, ang boses ng iyong device ang gagamitin.",
                )}
          </p>
          <div className="grid gap-2">
            {VOICES.filter((v) => native || v.id === "phone").map((v) => (
              <Fragment key={v.id}>
                <Choice
                  active={(native ? settings.voice : "phone") === v.id}
                  onClick={() => setVoice(v.id)}
                  className="flex-col items-start py-3 text-left"
                >
                  <span>{v.name}</span>
                  <span className="text-small font-normal text-muted-foreground">{v.about}</span>
                  {native && v.id !== "phone" && voiceReady(v.id) && (
                    <span className="mt-1 text-small font-normal text-foreground">
                      {speedNote(voiceSpeed[v.id])}
                    </span>
                  )}
                </Choice>
                {native && v.id !== "phone" && v.id === settings.voice && (
                  <VoiceDownload voice={v.id} />
                )}
              </Fragment>
            ))}
          </div>
          <Btn
            variant="outline"
            className="mt-3 w-full"
            onClick={() => speak("voice-sample", SAMPLE, undefined, "en")}
          >
            <Volume2 className="size-5" aria-hidden /> {t("Try the voice", "Subukan ang boses")}
          </Btn>

          <p className="mb-3 mt-5 font-semibold">{t("Speed", "Bilis")}</p>
          <div className="grid grid-cols-3 gap-2">
            {[0.75, 0.9, 1.05].map((r, i) => (
              <Choice
                key={r}
                active={settings.voiceRate === r}
                onClick={() => update({ voiceRate: r })}
                className="justify-center"
              >
                {t(["Slow", "Gentle", "Normal"], ["Mabagal", "Banayad", "Karaniwan"])[i]}
              </Choice>
            ))}
          </div>

          <p className="mt-5 text-small text-muted-foreground">
            {t(
              "Tagalog prayers are read by your phone's Filipino voice.",
              "Binabasa ang mga dasal sa Tagalog gamit ang Filipino na boses ng iyong telepono.",
            )}
          </p>
          {native && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn
                variant="quiet"
                onClick={() =>
                  speak(
                    "voice-sample-tl",
                    "Ama namin, sumasalangit Ka. Sambahin ang ngalan Mo.",
                    undefined,
                    "tl",
                  )
                }
              >
                <Volume2 className="size-5" aria-hidden />{" "}
                {t("Try Filipino", "Subukan ang Filipino")}
              </Btn>
              <Btn variant="ghost" onClick={openVoiceInstall}>
                {t("Install voices", "Mag-install ng boses")}
              </Btn>
            </div>
          )}
        </Fold>
        <Fold
          title={t("Church calendar", "Kalendaryo ng Simbahan")}
          value={
            sundays === 3
              ? t("Feasts moved to Sunday", "Mga kapistahang inilipat sa Linggo")
              : t(
                  `${sundays} of 3 feasts moved to Sunday`,
                  `${sundays} sa 3 kapistahan ang inilipat sa Linggo`,
                )
          }
          {...fold("calendar")}
        >
          <p className="mb-3 text-muted-foreground">
            {t(
              "In many countries, including the Philippines and most of the United States, these feasts are kept on the nearest Sunday.",
              "Sa maraming bansa, kasama ang Pilipinas at karamihan ng Estados Unidos, ipinagdiriwang ang mga kapistahang ito sa pinakamalapit na Linggo.",
            )}
          </p>
          <List>
            <Switch
              label={t("Epiphany on Sunday", "Epipanya sa Linggo")}
              detail={t("Otherwise January 6", "Kung hindi, Enero 6")}
              checked={settings.calendar.epiphanySunday}
              onChange={(v) => setCalendar({ epiphanySunday: v })}
            />
            <Switch
              label={t("Ascension on Sunday", "Pag-akyat sa Langit sa Linggo")}
              detail={t(
                "Otherwise the Thursday 40 days after Easter",
                "Kung hindi, ang Huwebes 40 araw pagkatapos ng Pasko ng Pagkabuhay",
              )}
              checked={settings.calendar.ascensionSunday}
              onChange={(v) => setCalendar({ ascensionSunday: v })}
            />
            <Switch
              label={t("Corpus Christi on Sunday", "Corpus Christi sa Linggo")}
              detail={t(
                "Otherwise the Thursday after Trinity Sunday",
                "Kung hindi, ang Huwebes pagkatapos ng Linggo ng Santatlo",
              )}
              checked={settings.calendar.corpusChristiSunday}
              onChange={(v) => setCalendar({ corpusChristiSunday: v })}
            />
          </List>
        </Fold>
      </div>

      <AskScriptureSettings />

      <div className="mt-9 border-t">
        <Fold
          title={t("Credits", "Mga pinagkunan")}
          value={t(
            "Calendar, voices, search, AI and icons",
            "Kalendaryo, mga boses, paghahanap, AI at mga icon",
          )}
          open={credits}
          onToggle={() => setCredits(!credits)}
        >
          <p className="text-small text-muted-foreground">
            {t(
              "Mass calendar and reading list adapted from the public-domain Tamil Catholic Lectionary project by Br. Jayarathina Madharasan SDR. Voices: Supertonic (Grace, Gabriel) and Piper (Alan), run on the phone with sherpa-onnx. Ask Scripture: all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0) with ONNX Runtime, cross-references from OpenBible.info (CC BY), and the optional SmolLM2 360M Instruct (Hugging Face, Apache-2.0) run by llama.cpp through wllama, or the optional Qwen2.5 1.5B Instruct (Qwen team, Apache-2.0) run by llama.cpp. Icons: useAnimations (MIT). Everything you save stays on this phone.",
              "Ang kalendaryo ng Misa at listahan ng mga pagbasa ay hango sa pampublikong proyektong Tamil Catholic Lectionary ni Br. Jayarathina Madharasan SDR. Mga boses: Supertonic (Grace, Gabriel) at Piper (Alan), tumatakbo sa telepono gamit ang sherpa-onnx. Magtanong sa Kasulatan: all-MiniLM-L6-v2 (sentence-transformers, Apache-2.0) gamit ang ONNX Runtime, cross-references mula sa OpenBible.info (CC BY), at ang opsyonal na SmolLM2 360M Instruct (Hugging Face, Apache-2.0) na pinatatakbo ng llama.cpp sa pamamagitan ng wllama, o ang opsyonal na Qwen2.5 1.5B Instruct (Qwen team, Apache-2.0) na pinatatakbo ng llama.cpp. Mga icon: useAnimations (MIT). Lahat ng sine-save mo ay nasa teleponong ito lamang.",
            )}
          </p>
        </Fold>
      </div>
    </Page>
  );
}
