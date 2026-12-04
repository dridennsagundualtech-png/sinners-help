/**
 * Words for Ask Scripture: Tagalog to English, everyday English to the words the Bible uses,
 * a small stop-word list and a light stemmer. Everything here is plain data and pure functions,
 * so retrieval works the same on the phone and in tests.
 */

/** Light English stemmer: enough to match worry/worried/worries, sin/sins/sinned, etc. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[’']/g, "");
  if (w.length <= 3) return w;
  for (const [suf, rep] of [
    ["iness", "y"],
    ["ness", ""],
    ["ies", "y"],
    ["ied", "y"],
    ["ying", "y"],
    ["ing", ""],
    ["edly", ""],
    ["ed", ""],
    ["ly", ""],
    ["es", ""],
    ["s", ""],
  ] as const) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      w = w.slice(0, w.length - suf.length) + rep;
      break;
    }
  }
  // doubled consonant left by -ing/-ed: "sinned" -> "sinn" -> "sin"
  if (/([bdglmnprt])\1$/.test(w)) w = w.slice(0, -1);
  return w;
}

export const STOPWORDS = new Set(
  (
    "a an the and or but if so of to in on at by for with from into about as is am are was were be been being " +
    "i me my mine myself you your yours we us our they them their he him his she her it its this that these those " +
    "do does did doing have has had having can could should would will shall may might must not no nor very too " +
    "just than then there here when where why how what which who whom whose all any some more most much many " +
    "really feel feeling felt im ive dont cant wont its thats get got go going want know think like help please " +
    "ako ko ang ng mga sa na at ay si ni kay mo ka ba po opo naman lang din rin pa kasi para kung pero dahil " +
    "siya sila kami tayo kayo ito iyan iyon yung yun nang nag may wala hindi oo talaga sobrang ano paano bakit"
  ).split(/\s+/),
);

/**
 * Tagalog (and common Taglish) words to English. Questions are read in both languages:
 * the English words feed the keyword and meaning search, which run on English text.
 */
export const TAGALOG: Record<string, string> = {
  diyos: "god",
  panginoon: "lord",
  hesus: "jesus",
  kristo: "christ",
  maria: "mary",
  espiritu: "spirit",
  dasal: "prayer",
  magdasal: "pray",
  nagdarasal: "praying",
  panalangin: "prayer",
  manalangin: "pray",
  kasalanan: "sin",
  nagkasala: "sinned",
  makasalanan: "sinner",
  patawad: "forgive",
  patawarin: "forgive",
  mapatawad: "forgive",
  magpatawad: "forgive",
  kapatawaran: "forgiveness",
  awa: "mercy",
  maawa: "mercy",
  galit: "anger",
  nagagalit: "angry",
  poot: "wrath",
  inis: "irritated",
  naiinis: "irritated",
  takot: "fear",
  natatakot: "afraid",
  kaba: "nervous",
  kinakabahan: "anxious",
  balisa: "anxious",
  pagkabalisa: "anxiety",
  alala: "worry",
  "nag-aalala": "worried",
  "pag-aalala": "worry",
  pangamba: "fear",
  lungkot: "sadness",
  malungkot: "sad",
  kalungkutan: "sadness",
  iyak: "weep",
  umiiyak: "weeping",
  luha: "tears",
  "nag-iisa": "alone",
  "mag-isa": "alone",
  iniwan: "abandoned",
  pinabayaan: "forsaken",
  tinalikuran: "rejected",
  libog: "lust",
  pagnanasa: "lust",
  kahalayan: "lust",
  malaswa: "impure",
  kalinisan: "purity",
  porno: "pornography",
  pakikiapid: "fornication",
  pangangalunya: "adultery",
  tukso: "temptation",
  tinutukso: "tempted",
  bisyo: "vice",
  alak: "wine",
  lasing: "drunk",
  sugal: "gambling",
  droga: "drugs",
  inggit: "envy",
  naiinggit: "envious",
  selos: "jealous",
  mayabang: "proud",
  kayabangan: "pride",
  kapalaluan: "pride",
  kababaang: "humility",
  "kababaang-loob": "humility",
  namatay: "died",
  pumanaw: "died",
  patay: "dead",
  kamatayan: "death",
  libing: "burial",
  pagluluksa: "mourning",
  sakit: "sickness",
  karamdaman: "illness",
  gumaling: "healed",
  kagalingan: "healing",
  ospital: "sickness",
  pamilya: "family",
  magulang: "parents",
  nanay: "mother",
  tatay: "father",
  ina: "mother",
  ama: "father",
  anak: "children",
  kapatid: "brother",
  asawa: "spouse",
  "mag-asawa": "marriage",
  kasal: "marriage",
  hiwalay: "separation",
  kabit: "adultery",
  jowa: "relationship",
  nobyo: "boyfriend",
  nobya: "girlfriend",
  pera: "money",
  trabaho: "work",
  utang: "debt",
  mahirap: "poor",
  kahirapan: "poverty",
  sweldo: "wages",
  "pag-asa": "hope",
  pananampalataya: "faith",
  tiwala: "trust",
  magtiwala: "trust",
  duda: "doubt",
  nagdududa: "doubting",
  "pag-aalinlangan": "doubt",
  pagod: "weary",
  tamad: "lazy",
  katamaran: "sloth",
  tinatamad: "lazy",
  kasinungalingan: "lie",
  nagsinungaling: "lied",
  sinungaling: "liar",
  tsismis: "gossip",
  chismis: "gossip",
  mura: "cursing",
  salamat: "thanks",
  pasasalamat: "thanksgiving",
  masaya: "joy",
  kagalakan: "joy",
  biyaya: "blessing",
  kalooban: "will",
  desisyon: "decision",
  magpasya: "decide",
  bokasyon: "vocation",
  nalilito: "confused",
  kumpisal: "confession",
  mangumpisal: "confess",
  magsisi: "repent",
  pagsisisi: "repentance",
  simbahan: "church",
  misa: "mass",
  nagsisimba: "church",
  bumalik: "return",
  babalik: "return",
  kapayapaan: "peace",
  pahinga: "rest",
  lakas: "strength",
  mahina: "weak",
  tulong: "help",
  tulungan: "help",
  puso: "heart",
  kaluluwa: "soul",
  buhay: "life",
  hinaharap: "future",
  kinabukasan: "future",
  bukas: "tomorrow",
  kaaway: "enemy",
  kaibigan: "friend",
  "pag-ibig": "love",
  mahal: "love",
  pagmamahal: "love",
  kahihiyan: "shame",
  hiya: "shame",
  nahihiya: "ashamed",
  kinukutya: "mocked",
  inaapi: "persecuted",
  tiyaga: "patience",
  paghihintay: "waiting",
  naghihintay: "waiting",
  naiinip: "impatient",
};

/** Everyday words to words the Douay-Rheims and the CPDV use, added to keyword search. */
export const BIBLE_WORDS: Record<string, string[]> = {
  anxious: ["solicitous", "anxious", "troubled"],
  anxiety: ["solicitous", "anxious", "troubled"],
  worry: ["solicitous", "anxious", "care"],
  worried: ["solicitous", "anxious", "care"],
  stress: ["troubled", "affliction", "care"],
  lust: ["lust", "concupiscence", "fornication", "desire"],
  porn: ["lust", "concupiscence", "eyes"],
  pornography: ["lust", "concupiscence", "eyes"],
  sex: ["fornication", "flesh"],
  love: ["love", "charity"],
  angry: ["anger", "wrath", "indignation"],
  anger: ["anger", "wrath", "indignation"],
  mad: ["anger", "wrath"],
  sad: ["sorrow", "sad", "mourn", "grief"],
  sadness: ["sorrow", "grief", "mourn"],
  depressed: ["sorrow", "afflicted", "broken"],
  depression: ["sorrow", "afflicted", "broken"],
  lonely: ["alone", "desolate", "forsaken"],
  alone: ["alone", "desolate", "forsaken"],
  abandoned: ["forsaken", "forsake", "leave"],
  afraid: ["fear", "afraid"],
  scared: ["fear", "afraid"],
  forgive: ["forgive", "forgiven", "pardon"],
  forgiveness: ["forgive", "forgiveness", "pardon", "remission"],
  guilt: ["iniquity", "sin", "transgression"],
  shame: ["confounded", "shame", "ashamed"],
  sick: ["sick", "infirmity", "sickness", "heal"],
  illness: ["infirmity", "sickness", "heal"],
  died: ["dead", "death", "asleep", "rest"],
  death: ["death", "dead", "resurrection"],
  money: ["riches", "money", "mammon", "treasure"],
  job: ["work", "labour", "bread"],
  work: ["work", "labour"],
  poor: ["poor", "needy", "want"],
  tired: ["weary", "labour", "burdened", "rest"],
  weary: ["weary", "burdened", "rest"],
  hope: ["hope", "trust"],
  hopeless: ["hope", "despair"],
  trust: ["trust", "hope", "confidence"],
  doubt: ["doubt", "unbelief", "faith"],
  proud: ["proud", "pride", "haughty"],
  jealous: ["envy", "jealous", "emulation"],
  lazy: ["slothful", "sluggard", "idle"],
  gossip: ["tongue", "detraction", "whisperer"],
  lie: ["lie", "lying", "deceit", "false"],
  drunk: ["drunk", "wine", "sober"],
  addiction: ["bondage", "slave", "yoke"],
  temptation: ["temptation", "tempted", "tempt"],
  thankful: ["thanks", "thanksgiving", "praise"],
  grateful: ["thanks", "thanksgiving", "praise"],
  decision: ["counsel", "wisdom", "way"],
  confused: ["wisdom", "counsel", "understanding"],
  family: ["house", "household", "father", "mother"],
  marriage: ["wife", "husband", "marriage"],
  enemy: ["enemy", "enemies", "persecute"],
};

export interface ParsedQuestion {
  /** Lowercased text with Tagalog words replaced by English, for the meaning model. */
  english: string;
  /** Content words (stemmed) for keyword search, including Bible-vocabulary expansions. */
  terms: string[];
  /** Lowercased original text, for phrase matching against topic words. */
  lower: string;
}

const WORD = /[\p{L}\p{N}'’-]+/gu;

export function parseQuestion(question: string): ParsedQuestion {
  const lower = question.toLowerCase().normalize("NFC");
  const words = lower.match(WORD) ?? [];
  const english: string[] = [];
  for (const w of words) {
    const tr = TAGALOG[w];
    if (tr !== undefined) {
      if (tr) english.push(tr);
    } else english.push(w);
  }
  const terms = new Set<string>();
  for (const w of english) {
    if (STOPWORDS.has(w) || w.length < 3) continue;
    terms.add(stem(w));
    for (const extra of BIBLE_WORDS[w] ?? []) terms.add(stem(extra));
  }
  return { english: english.join(" "), terms: [...terms], lower };
}
