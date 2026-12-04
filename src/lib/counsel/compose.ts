/**
 * The words around the verses when no AI reflection is written: the pastoral word of the matched
 * situation (data/counsel-topics.ts) or a general one, the suggested practices, and the help card
 * for someone in danger.
 */
import type { CounselTopic } from "@/data/counsel-topics";
import { MYSTERY_SETS, type MysterySetId } from "@/data/rosary";
import { prayerById } from "@/data/prayers";
import { guideById } from "@/data/practices";
import { TL, t } from "@/lib/lang";

export interface CounselAction {
  id: string;
  label: string;
  /** Where it goes: a hash route, or "rosary:<set>" handled by the screen. */
  to: string;
}

export function counselText(topics: CounselTopic[]): string {
  const first = topics[0];
  if (first) return TL ? first.counsel.tl : first.counsel.en;
  return t(
    "Here are passages of Scripture that speak to what you wrote. Read them slowly, and tell God plainly what you are carrying. He knows it already, and he cares for you. If it weighs on your conscience, Confession is there for you; if it weighs on your heart, so is he.",
    "Narito ang mga sipi ng Kasulatan na tumutugon sa isinulat mo. Basahin ang mga ito nang dahan-dahan, at sabihin nang tapat sa Diyos ang pasan mo. Alam na Niya ito, at mahalaga ka sa Kanya. Kung bumabagabag ito sa iyong budhi, nariyan ang Kumpisal; kung bumibigat ito sa iyong puso, nariyan Siya.",
  );
}

const ROSARY_SETS: MysterySetId[] = ["joyful", "sorrowful", "glorious", "luminous"];

function actionFor(code: string): CounselAction | null {
  const [kind, arg = ""] = code.split(":");
  switch (kind) {
    case "confession":
      return {
        id: code,
        label: t("Go to the Confession guide", "Buksan ang gabay sa Kumpisal"),
        to: "/prayers/confession",
      };
    case "examen":
      return {
        id: code,
        label: t("Examine my conscience tonight", "Suriin ang budhi ngayong gabi"),
        to: "/prayers/examen",
      };
    case "chaplet":
      return {
        id: code,
        label: t("Pray the Divine Mercy Chaplet", "Dasalin ang Koronilya ng Banal na Awa"),
        to: "/prayers/chaplet",
      };
    case "rosary": {
      if (!ROSARY_SETS.includes(arg as MysterySetId)) return null;
      const name = MYSTERY_SETS[arg as MysterySetId].name;
      return { id: code, label: t(`Pray the ${name}`, `Dasalin ang ${name}`), to: `rosary:${arg}` };
    }
    case "prayer": {
      const p = prayerById(arg);
      return p
        ? { id: code, label: t(`Pray: ${p.title}`, `Dasalin: ${p.title}`), to: `/prayers/${p.id}` }
        : null;
    }
    case "guide": {
      const g = guideById(arg);
      return g
        ? { id: code, label: t(`Read: ${g.title}`, `Basahin: ${g.title}`), to: `/learn/${g.id}` }
        : null;
    }
    default:
      return null;
  }
}

/** Practices to suggest: the topics' own, or a gentle default. At most four. */
export function counselActions(topics: CounselTopic[]): CounselAction[] {
  const codes = topics.length
    ? topics.flatMap((tp) => tp.actions)
    : ["chaplet", "rosary:sorrowful", "confession"];
  const out: CounselAction[] = [];
  for (const c of codes) {
    const a = actionFor(c);
    if (a && !out.some((x) => x.id === a.id)) out.push(a);
    if (out.length === 4) break;
  }
  return out;
}

/** Help lines shown first when a question mentions danger to life or abuse. */
export const CRISIS_HELP = {
  title: () => t("Please reach out now", "Pakiusap, humingi ng tulong ngayon"),
  body: () =>
    t(
      "If you are thinking of ending your life, or someone is hurting you, you deserve help today. Call someone who can be with you, or one of these lines. You are not alone, and God has not left you.",
      "Kung iniisip mong wakasan ang iyong buhay, o may nananakit sa iyo, nararapat kang matulungan ngayon. Tumawag sa taong makakasama mo, o sa isa sa mga linyang ito. Hindi ka nag-iisa, at hindi ka iniwan ng Diyos.",
    ),
  lines: () => [
    { label: t("Emergency (Philippines)", "Emergency (Pilipinas)"), number: "911" },
    { label: t("NCMH crisis line, 24 hours", "NCMH crisis line, 24 oras"), number: "1553" },
    { label: t("NCMH crisis line (mobile)", "NCMH crisis line (mobile)"), number: "0917 899 8727" },
  ],
  elsewhere: () =>
    t(
      "Outside the Philippines, call your local emergency number.",
      "Sa labas ng Pilipinas, tumawag sa lokal na emergency number.",
    ),
};
