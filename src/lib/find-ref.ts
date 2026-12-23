/**
 * Reads a Bible reference typed into a search box: "John 3:16", "jn 3 16", "1 cor 13:4-7",
 * "Psalm 23", "Juan 3:16", "Awit 23", "II Samuel 7". English and Tagalog names, the usual
 * abbreviations, and names typed only part way. Psalm numbers are the app's (Hebrew) numbers.
 */
import { BOOKS, bookById } from "@/data/books";

export interface FoundRef {
  book: string;
  /** Missing when only a book was typed. */
  ch?: number;
  v?: number;
  /** Last verse of a range. */
  to?: number;
  /** The chapter typed, when the book doesn't have that many. */
  over?: number;
}

/**
 * Other names for each book, lowercase and without accents: Tagalog first, then abbreviations and
 * the names in older Catholic Bibles. The book's number is left out ("corinto", not "1 corinto").
 */
const ALIASES: Record<string, string> = {
  GEN: "gen gn henesis",
  EXO: "exodo exod exo ex",
  LEV: "levitico lev lv",
  NUM: "bilang numero num nm nb",
  DEU: "deuteronomio deut deu dt",
  JOS: "josue josh jos",
  JDG: "hukom judg jdg jgs",
  RUT: "rut rth",
  "1SA": "sam sm samwel",
  "1KI": "hari kgs kgs. ki",
  "1CH": "cronica kronika chron chr paralipomenon",
  EZR: "esdras ezr",
  NEH: "nehemias neh",
  TOB: "tobias tobit tob tb",
  JDT: "judit jdt jth",
  EST: "ester esth est",
  "1MA": "macabeo makabeo macc mac machabees",
  JOB: "jb",
  PSA: "psalm salmo awit ps psa pss psm slm",
  PRO: "kawikaan prov pro prv",
  ECC: "eclesiastes mangangaral qoheleth eccles eccl ecc",
  SNG: "awit ni solomon|awit ng mga awit|awit ni salomon|song of solomon|song of songs|canticle of canticles|canticle|canticles|song|songs|sng|sg",
  WIS: "karunungan|karunungan ni solomon|wisdom of solomon|wis|ws",
  SIR: "sirac|sirak|eclesiastico|ecclesiasticus|sir",
  ISA: "isaias isa is",
  JER: "jeremias jer jr",
  LAM: "panaghoy lam",
  BAR: "baruc baruk bar",
  EZK: "ezequiel ezechiel ezek ezk ez",
  DAN: "dan dn",
  HOS: "oseas osee hos",
  JOL: "jl",
  AMO: "am",
  OBA: "obadias abdias obad ob",
  JON: "jonas jon",
  MIC: "mikas miqueas micheas mic mi",
  NAM: "nah na",
  HAB: "habakuk habacuc hab hb",
  ZEP: "zefanias sofonias sophonias zeph zep",
  HAG: "hagai hageo ageo aggeus hag hg",
  ZEC: "zacarias zech zec zc",
  MAL: "malakias malaquias malachias mal ml",
  MAT: "mateo matt mat mt",
  MRK: "marcos mk mrk mar mc",
  LUK: "lucas lukas lk luk lc",
  JHN: "juan jn jhn joh",
  ACT: "gawa|gawa ng mga apostol|acts of the apostles|act",
  ROM: "roma rom rm",
  "1CO": "corinto cor korinto",
  GAL: "galacia galasya gal",
  EPH: "efeso eph ep",
  PHP: "filipos pilipos phil php",
  COL: "colosas kolosas col",
  "1TH": "tesalonica thess thes th tesalonika",
  "1TI": "timoteo tim tm",
  TIT: "tito tit",
  PHM: "filemon philem phlm phm",
  HEB: "hebreo heb",
  JAS: "santiago jas jam jm",
  "1PE": "pedro pet pt",
  "1JN": "juan jn jhn joh",
  JUD: "judas jud",
  REV: "pahayag|apocalipsis|apocalypse|apoc|revelations|rev|rv",
};

/** Aliases too close to another word to open a book when no chapter follows. */
const ONLY_WITH_NUMBER = new Set(["judas", "song", "songs", "tito", "hari", "bilang", "numero"]);

const flat = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface Name {
  text: string;
  /** Books this name can be: "corinthians" is two. */
  books: { id: string; n: number }[];
  /** A full name can be typed part way ("reve"); an abbreviation can't. */
  full: boolean;
}

const NAMES: Name[] = (() => {
  const map = new Map<string, Name>();
  const add = (text: string, id: string, n: number, full: boolean) => {
    const e = map.get(text) ?? { text, books: [], full: false };
    if (!e.books.some((b) => b.id === id)) e.books.push({ id, n });
    e.full ||= full;
    map.set(text, e);
  };
  for (const b of BOOKS) {
    const m = /^([123]) (.+)$/.exec(b.name);
    const n = m ? Number(m[1]) : 0;
    add(flat(m ? m[2]! : b.name), b.id, n, true);
    // 2 and 3 John share the aliases of 1 John, and so on.
    const list = ALIASES[n > 1 ? `1${b.id.slice(1)}` : b.id] ?? "";
    for (const a of list.includes("|") ? list.split("|") : list.split(" "))
      if (a) add(a, b.id, n, a.length > 4);
  }
  return [...map.values()];
})();

const NUMBER: Record<string, number> = {
  "1": 1,
  "2": 2,
  "3": 3,
  i: 1,
  ii: 2,
  iii: 3,
  "1st": 1,
  "2nd": 2,
  "3rd": 3,
  first: 1,
  second: 2,
  third: 3,
  unang: 1,
  ikalawang: 2,
  ikatlong: 3,
};

const SHAPE =
  /^(?:(1st|2nd|3rd|[123]|i{1,3}|first|second|third|unang|ikalawang|ikatlong)(?=[\s.]|(?<=\d)[a-z])[\s.]*)?([a-z][a-z' ]*?)[\s.]*(?:(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?[a-z]?)?)?[\s.,;:-]*$/;

/** Books by a typed name: exact names and abbreviations first, else names that begin like it. */
function booksNamed(name: string, n: number, hasNumber: boolean): string[] {
  const pick = (list: Name[]) => {
    const all = list.flatMap((x) => x.books);
    const ids = all
      // "John" is the Gospel; "1 John" the letter; "Corinthians" may be either letter.
      .filter((b) => (n ? b.n === n : b.n === 0 || !all.some((o) => o.n === 0)))
      .map((b) => b.id);
    return [...new Set(ids)];
  };
  const exact = NAMES.filter((x) => x.text === name);
  if (!hasNumber && (ONLY_WITH_NUMBER.has(name) || (exact.length && !exact.some((x) => x.full))))
    return [];
  const found = pick(exact);
  if (found.length) return found;
  if (name.length < (hasNumber ? 3 : 4)) return [];
  const begun = pick(NAMES.filter((x) => x.full && x.text.startsWith(name)));
  // "Ma 3" could be many books; "Phil" is settled above, by its abbreviation.
  return begun.length <= 2 ? begun : [];
}

/** The passages a query names, best first; empty when it isn't a reference. */
export function findRefs(query: string): FoundRef[] {
  const q = flat(query)
    .replace(/[–—]/g, "-")
    .replace(/[“”"()[\]]/g, " ")
    .replace(/\btaga\s*-\s*/g, "")
    .replace(/^([12])\s*ch\b/, "$1 chronicles")
    .replace(/\b(?:chapters?|chap|ch|kabanata|kab)\b\.?/g, " ")
    .replace(/\b(?:verses?|vv?|vs|talata|tal)\b\.?\s*(?=\d)/g, ":")
    .replace(/\s*:\s*:?\s*/g, ":")
    .replace(/\s+/g, " ")
    .trim();
  const m = SHAPE.exec(q);
  if (!m) return [];
  const name = m[2]!
    .replace(/^(?:ang |the )?(?:(?:aklat|sulat|libro|book|gospel|letter|ebanghelyo) )?/, "")
    .replace(/^(?:(?:according )?(?:to|of|ng|ni|kay|kina|sa|st|saint|san) )+/, "")
    .replace(/^(?:the |mga )+/, "")
    .replace(/^taga /, "")
    .trim();
  if (!name) return [];
  const ch = m[3] ? Number(m[3]) : undefined;
  const v = m[4] ? Number(m[4]) : undefined;
  const to = m[5] ? Number(m[5]) : undefined;
  return booksNamed(name, m[1] ? (NUMBER[m[1]] ?? 0) : 0, ch !== undefined).map((book) => {
    const chapters = bookById(book)!.chapters;
    if (ch === undefined) return { book };
    // "Jude 5": a book of one chapter is quoted by verse alone.
    if (chapters === 1 && v === undefined && ch > 1) return { book, ch: 1, v: ch };
    if (ch < 1 || ch > chapters) return { book, over: ch };
    const out: FoundRef = { book, ch };
    if (v) {
      out.v = v;
      if (to && to > v) out.to = to;
    }
    return out;
  });
}

/** "John", "John 3", "John 3:16-18"; Psalm 23, not Psalms 23. */
export function refName({ book, ch, v, to }: FoundRef): string {
  const name = bookById(book)?.name ?? book;
  if (ch === undefined) return name;
  return `${book === "PSA" ? "Psalm" : name} ${ch}${v ? `:${v}${to ? `-${to}` : ""}` : ""}`;
}
