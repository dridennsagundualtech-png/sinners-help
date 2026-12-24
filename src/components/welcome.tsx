import { Link } from "@tanstack/react-router";
import { Languages, Moon, Smartphone, Sun } from "@/components/icons";
import { Btn, Choice } from "@/components/app-ui";
import { LANG, setLang, t, type Lang } from "@/lib/lang";
import { TEXT_SCALES, textSizeName, useSettings } from "@/lib/settings";

/** Shown once, before anything else: language, text size and theme. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { settings, update } = useSettings();
  const pickLang = (lang: Lang) => {
    if (lang !== LANG) setLang(lang);
  };
  return (
    <main className="pt-safe relative mx-auto flex min-h-dvh max-w-xl flex-col px-4">
      <div className="ribbon right-6" aria-hidden />
      <header className="pr-10 pt-10">
        <h1 className="font-serif text-page font-semibold leading-tight">Sinner's Help</h1>
        <p className="mt-2 text-muted-foreground">
          {t(
            "The Bible, the Mass of the day, the Rosary and prayers. Everything works without internet and stays on this phone.",
            "Ang Bibliya, ang Misa ng araw, ang Rosaryo at mga dasal. Gumagana ang lahat kahit walang internet at nananatili sa teleponong ito.",
          )}
        </p>
      </header>

      <fieldset className="mt-8">
        <legend className="mb-3 font-semibold">Language · Wika</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
          <Choice active={LANG === "en"} onClick={() => pickLang("en")} className="justify-center">
            <Languages className="size-5" aria-hidden /> English
          </Choice>
          <Choice active={LANG === "tl"} onClick={() => pickLang("tl")} className="justify-center">
            <Languages className="size-5" aria-hidden /> Tagalog
          </Choice>
        </div>
      </fieldset>

      <fieldset className="mt-7">
        <legend className="mb-3 font-semibold">{t("Text size", "Laki ng teksto")}</legend>
        <div className="grid grid-cols-5 gap-2">
          {TEXT_SCALES.map((s) => (
            <Choice
              key={s}
              active={settings.textScale === s}
              onClick={() => update({ textScale: s })}
              className="justify-center px-0!"
              aria-label={textSizeName(s)}
            >
              <span className="font-serif font-medium" style={{ fontSize: `${15 * s}px` }}>
                Aa
              </span>
            </Choice>
          ))}
        </div>
        <p className="scripture mt-3">In the beginning God created heaven, and earth.</p>
      </fieldset>

      <fieldset className="mb-8 mt-7">
        <legend className="mb-3 font-semibold">{t("Theme", "Tema")}</legend>
        <ThemeChoices />
      </fieldset>

      <div className="sticky bottom-0 -mx-4 mt-auto border-t bg-background px-4 pb-[calc(0.5rem+var(--safe-bottom))] pt-4">
        <Btn className="w-full" onClick={onDone}>
          {t("Begin", "Magsimula")}
        </Btn>
        <Link
          to="/more/backup"
          onClick={onDone}
          className="mt-2 flex min-h-11 items-center justify-center text-center text-small underline underline-offset-4"
        >
          {t("I have a copy from another phone", "May kopya ako mula sa ibang telepono")}
        </Link>
      </div>
    </main>
  );
}

export function ThemeChoices() {
  const { settings, update } = useSettings();
  const choices = [
    ["light", t("Light", "Maliwanag"), Sun],
    ["dark", t("Dark", "Madilim"), Moon],
    ["phone", t("Same as the phone", "Gaya ng telepono"), Smartphone],
  ] as const;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
      {choices.map(([id, name, Icon]) => (
        <Choice
          key={id}
          active={settings.theme === id}
          onClick={() => update({ theme: id })}
          className={`justify-center ${id === "phone" ? "col-span-full" : ""}`}
        >
          <Icon className="size-5" aria-hidden /> {name}
        </Choice>
      ))}
    </div>
  );
}
