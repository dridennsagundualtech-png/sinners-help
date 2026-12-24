/**
 * Practices suggested after an Ask Scripture answer, chosen from what the retrieved verses
 * actually say: a verse about forgiving points to the Divine Mercy Chaplet, one about sin and
 * mercy to Confession, one about the heart or the eyes to the examination of conscience, and so
 * on. Each comes with one short line naming the verse, so it is clear why it is suggested. The
 * matched situation's own practices fill any gap. Read from the Catholic Public Domain Version
 * text (the same text the AI reads).
 */
import type { CounselTopic } from "@/data/counsel-topics";
import { t } from "@/lib/lang";
import { actionFor, counselActions, type CounselAction } from "./compose";

export interface PracticeSuggestion extends CounselAction {
  /** Why, in one short line naming the verse; empty for the situation's own practices. */
  why: string;
}

interface Rule {
  /** Matched against the verse text, lowercased. */
  test: RegExp;
  code: string;
  why: (ref: string) => string;
}

// First match wins for each verse, so the more specific rules come first.
const RULES: Rule[] = [
  {
    test: /\btempt|\bdevil\b|\bsatan\b|\badversary\b|\bevil one\b/,
    code: "prayer:st-michael",
    why: (r) =>
      t(
        `${r} speaks of temptation: ask St. Michael to defend you.`,
        `Tungkol sa tukso ang ${r}: hilingin kay San Miguel na ipagtanggol ka.`,
      ),
  },
  {
    test: /\bforgiv|\bforgave\b|\bdebt|\bdebtors?\b/,
    code: "chaplet",
    why: (r) =>
      t(
        `${r} speaks of forgiving: pray the Chaplet for the one you need to forgive.`,
        `Tungkol sa pagpapatawad ang ${r}: ipagdasal sa Koronilya ang taong kailangan mong patawarin.`,
      ),
  },
  {
    test: /\bconfess|\biniquit|\btransgress|\brepent|\bpenance\b|\bsins?\b|\bwash\b|\bclean(?:se)?\b/,
    code: "confession",
    why: (r) =>
      t(
        `${r} speaks of sin and God's mercy: receive his forgiveness in Confession.`,
        `Tungkol sa kasalanan at awa ng Diyos ang ${r}: tanggapin ang Kanyang patawad sa Kumpisal.`,
      ),
  },
  {
    test: /\bdeath\b|\bdied\b|\bdead\b|\bsleeping\b|\bresurrection\b/,
    code: "prayer:eternal-rest",
    why: (r) =>
      t(
        `${r} speaks of death and new life: pray Eternal Rest for those you have lost.`,
        `Tungkol sa kamatayan at bagong buhay ang ${r}: dasalin ang Eternal Rest para sa mga yumao.`,
      ),
  },
  {
    test: /\bsuffer|\bcross\b|\baffliction|\btribulation|\bweep|\btears\b|\bsorrow|\bgriev|\bmourn/,
    code: "rosary:sorrowful",
    why: (r) =>
      t(
        `${r} speaks of sorrow: pray the Sorrowful Mysteries and give yours to Jesus.`,
        `Tungkol sa dalamhati ang ${r}: dasalin ang Misteryo ng Hapis at ialay ang iyo kay Hesus.`,
      ),
  },
  {
    test: /\banxious|\bworr|\bafraid\b|\bfear\b|\btroubled\b|\bcares?\b|\bburden/,
    code: "prayer:memorare",
    why: (r) =>
      t(
        `${r} speaks of worry: hand it to Our Lady in the Memorare.`,
        `Tungkol sa pag-aalala ang ${r}: ipagkatiwala ito sa Mahal na Birhen sa Memorare.`,
      ),
  },
  {
    test: /\bmercy\b|\bmerciful\b|\bcompassion/,
    code: "chaplet",
    why: (r) =>
      t(
        `${r} speaks of God's mercy: trust in it with the Divine Mercy Chaplet.`,
        `Tungkol sa awa ng Diyos ang ${r}: magtiwala rito sa Koronilya ng Banal na Awa.`,
      ),
  },
  {
    test: /\bheart\b|\beyes?\b|\bthoughts?\b|\btongue\b|\bmouth\b|\blips\b|\bdesires?\b|\bconcupiscence\b/,
    code: "examen",
    why: (r) =>
      t(
        `${r} looks into the heart: take a few quiet minutes to examine your conscience.`,
        `Tumitingin sa puso ang ${r}: maglaan ng ilang tahimik na minuto sa pagsusuri ng budhi.`,
      ),
  },
  {
    test: /\brejoic|\bjoy\b|\bthanks|\bthanksgiving\b|\bpraise\b|\bglory\b/,
    code: "rosary:glorious",
    why: (r) =>
      t(
        `${r} speaks of joy and thanks: pray the Glorious Mysteries.`,
        `Tungkol sa galak at pasasalamat ang ${r}: dasalin ang Misteryo ng Luwalhati.`,
      ),
  },
  {
    test: /\bspirit\b|\bwisdom\b|\bwisely\b|\bguide\b|\bway\b|\bpath\b/,
    code: "prayer:come-holy-spirit",
    why: (r) =>
      t(
        `${r} speaks of God's guidance: ask the Holy Spirit to lead you.`,
        `Tungkol sa paggabay ng Diyos ang ${r}: hilingin sa Espiritu Santo na akayin ka.`,
      ),
  },
  {
    test: /\bpray|\bask\b|\bseek\b|\bknock\b|\bwait\b|\bhope\b|\btrust/,
    code: "rosary:joyful",
    why: (r) =>
      t(
        `${r} invites you to pray and trust: pray the Joyful Mysteries with Mary.`,
        `Inaanyayahan ka ng ${r} na manalangin at magtiwala: dasalin ang Misteryo ng Tuwa kasama si Maria.`,
      ),
  },
];

/**
 * Up to `max` short, practical suggestions: one per verse that names a practice (in the order the
 * verses are shown), then the situation's own practices.
 */
export function versePractices(
  passages: { ref: string; text: string }[],
  topics: CounselTopic[],
  max = 3,
): PracticeSuggestion[] {
  const out: PracticeSuggestion[] = [];
  const have = (id: string) => out.some((x) => x.id === id);
  const about = new Set(topics.flatMap((tp) => tp.actions));
  for (const p of passages) {
    const text = p.text.toLowerCase();
    // A verse may speak of more than one thing (Matthew 6:12-14 forgives and names temptation):
    // what the situation is about comes first, then what the verse says most often.
    const weight = (r: Rule) =>
      (about.has(r.code) ? 100 : 0) + (text.match(new RegExp(r.test, "g"))?.length ?? 0);
    const rule = RULES.filter((r) => r.test.test(text) && !have(r.code)).sort(
      (a, b) => weight(b) - weight(a),
    )[0];
    const a = rule && actionFor(rule.code);
    if (rule && a) out.push({ ...a, why: rule.why(p.ref) });
    if (out.length >= max) return out;
  }
  for (const a of counselActions(topics)) {
    if (out.length >= max) break;
    if (!have(a.id)) out.push({ ...a, why: "" });
  }
  return out;
}
