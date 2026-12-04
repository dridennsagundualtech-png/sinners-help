#!/usr/bin/env python3
"""
Builds the Ethiopian Canon (Reference) library in public/ethiopic/ from public-domain English
texts. Run by .github/workflows/sinners-cure-ethiopic-data.yml (it needs the internet); the output
is reviewed and committed, so the app stays offline. Standard library only.

  python3 -I scripts/ethiopic/build.py <work dir> <out dir>

Writes <out>/<ID>.json (chapters of verses, like public/bible/) for every book it could build,
<out>/index.json (books, groups, sources, and the books that have no free English text), and
<work>/report.md. A source that fails is reported and its books are listed as unavailable.
"""
import html
import io
import json
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

WORK = Path(sys.argv[1])
OUT = Path(sys.argv[2])
WORK.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
report: list[str] = []

BRENTON = "https://ebible.org/Scriptures/eng-Brenton_usfm.zip"
KJVA = "https://ebible.org/Scriptures/eng-kjv2006_usfm.zip"
ENOCH = "https://raw.githubusercontent.com/open-canon/1-enoch-osis/main/"
JUBILEES = "https://sacred-texts.com/bib/jub/"
WIKISOURCE = "https://en.wikisource.org/w/api.php"

SOURCES = {
    "brenton": "Sir Lancelot C. L. Brenton, The Septuagint Version of the Old Testament (1844), public domain, via eBible.org",
    "kjva": "King James Version Apocrypha (1611), public domain, via eBible.org",
    "charles-enoch": "R. H. Charles, The Book of Enoch (1917), public domain, via open-canon/1-enoch-osis",
    "charles-jubilees": "R. H. Charles, The Book of Jubilees (1917), public domain, via sacred-texts.com",
}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "bible-reference-builder"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


# ---------- USFM ----------

NOTE = re.compile(r"\\(f|x|fe)\s.*?\\\1\*", re.S)
CHAR = re.compile(r"\\\+?[a-z]+\d*\*?")


def usfm_books(zdata: bytes) -> dict[str, list[list[str]]]:
    books: dict[str, list[list[str]]] = {}
    with zipfile.ZipFile(io.BytesIO(zdata)) as z:
        for name in z.namelist():
            if not name.lower().endswith((".usfm", ".sfm")):
                continue
            src = z.read(name).decode("utf-8-sig")
            m = re.search(r"^\\id\s+(\w+)", src, re.M)
            if not m:
                continue
            bid = m.group(1).upper()
            src = NOTE.sub("", src)
            src = re.sub(r"\\w\s+([^|\\]*)(\|[^\\]*)?\\w\*", r"\1", src)
            chapters: list[dict[int, list[str]]] = []
            cur: list[str] | None = None
            for line in src.splitlines():
                line = line.strip()
                if not line:
                    continue
                mc = re.match(r"\\c\s+(\d+)", line)
                if mc:
                    while len(chapters) < int(mc.group(1)):
                        chapters.append({})
                    cur = None
                    continue
                if not chapters:
                    continue
                parts = re.split(r"(\\v\s+\d+[a-z]?(?:-\d+)?\s)", line)
                head = parts[0]
                if re.match(r"\\(s\d?|ms\d?|mr|r|d|sp|cl|h|toc\d|mt\d?|ide|rem|sts)\b", head):
                    head = ""
                if cur is not None and head:
                    cur.append(head)
                for i in range(1, len(parts), 2):
                    vn = int(re.match(r"\\v\s+(\d+)", parts[i]).group(1))
                    cur = chapters[-1].setdefault(vn, [])
                    cur.append(parts[i + 1])
            out = []
            for ch in chapters:
                out.append([clean(" ".join(ch.get(v, []))) for v in range(1, max(ch) + 1)] if ch else [])
            books[bid] = out
    return books


def clean(s: str) -> str:
    s = re.sub(r"\\[a-z]+\d*\s*", " ", s)
    s = CHAR.sub("", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


# ---------- Book plan ----------
# (id, name, group, source key, source book id or loader)
# Groups: "shared" = also in the Catholic Bible; "extra" = Ethiopian canon only (extra-canonical
# for Catholics). Names as commonly given in English.
SHARED_OT = [
    ("GEN", "Genesis"), ("EXO", "Exodus"), ("LEV", "Leviticus"), ("NUM", "Numbers"),
    ("DEU", "Deuteronomy"), ("JOS", "Joshua"), ("JDG", "Judges"), ("RUT", "Ruth"),
    ("1SA", "1 Samuel"), ("2SA", "2 Samuel"), ("1KI", "1 Kings"), ("2KI", "2 Kings"),
    ("1CH", "1 Chronicles"), ("2CH", "2 Chronicles"), ("EZR", "Ezra"), ("NEH", "Nehemiah"),
    ("TOB", "Tobit"), ("JDT", "Judith"), ("EST", "Esther"), ("JOB", "Job"), ("PSA", "Psalms"),
    ("PRO", "Proverbs"), ("ECC", "Ecclesiastes"), ("SNG", "Song of Songs"), ("WIS", "Wisdom"),
    ("SIR", "Sirach"), ("ISA", "Isaiah"), ("JER", "Jeremiah"), ("LAM", "Lamentations"),
    ("BAR", "Baruch"), ("EZK", "Ezekiel"), ("DAN", "Daniel"), ("HOS", "Hosea"), ("JOL", "Joel"),
    ("AMO", "Amos"), ("OBA", "Obadiah"), ("JON", "Jonah"), ("MIC", "Micah"), ("NAM", "Nahum"),
    ("HAB", "Habakkuk"), ("ZEP", "Zephaniah"), ("HAG", "Haggai"), ("ZEC", "Zechariah"),
    ("MAL", "Malachi"),
]
# Brenton's ids for books whose USFM id differs (Greek Esther and Daniel include the additions).
BRENTON_ALT = {"EST": ["ESG", "EST"], "DAN": ["DAG", "DAN"], "BAR": ["BAR"]}

index: dict = {"sources": SOURCES, "books": [], "unavailable": []}


def add(bid: str, name: str, group: str, source: str, chapters: list[list[str]], note: str = ""):
    chapters = [[v for v in ch] for ch in chapters]
    while chapters and not any(chapters[-1]):
        chapters.pop()
    verses = sum(1 for ch in chapters for v in ch if v)
    if verses == 0:
        missing(name, group, f"{source}: no text found")
        return
    (OUT / f"{bid}.json").write_text(json.dumps(chapters, ensure_ascii=False, separators=(",", ":")))
    entry = {"id": bid, "name": name, "group": group, "source": source, "chapters": len(chapters)}
    if note:
        entry["note"] = note
    index["books"].append(entry)
    report.append(f"- {bid} {name}: {len(chapters)} chapters, {verses} verses ({source})")


def missing(name: str, group: str, why: str):
    index["unavailable"].append({"name": name, "group": group, "why": why})
    report.append(f"- MISSING {name}: {why}")


# Brenton
brenton: dict = {}
try:
    brenton = usfm_books(get(BRENTON))
    report.append(f"Brenton books found: {' '.join(sorted(brenton))}")
except Exception as e:  # noqa: BLE001
    report.append(f"Brenton failed: {e}")

for bid, name in SHARED_OT:
    src = next((brenton[x] for x in BRENTON_ALT.get(bid, [bid]) if x in brenton), None)
    if src is None:
        missing(name, "shared", "not in Brenton")
        continue
    chapters = src
    if bid == "PSA":
        chapters = src[:150]
    if bid == "BAR" and "LJE" in brenton:
        # The Letter of Jeremiah is Baruch 6 in Catholic Bibles.
        chapters = src[:5] + [brenton["LJE"][0]] if len(src) < 6 else src
    add(bid, name, "shared", "brenton", chapters)

if "PSA" in brenton and len(brenton["PSA"]) >= 151:
    add("PS151", "Psalm 151", "extra", "brenton", [brenton["PSA"][150]])
elif "PS2" in brenton:
    add("PS151", "Psalm 151", "extra", "brenton", brenton["PS2"])
else:
    missing("Psalm 151", "extra", "not in Brenton")

if "1ES" in brenton:
    add("1ES", "1 Esdras (Ezra Kali)", "extra", "brenton", brenton["1ES"])
else:
    missing("1 Esdras", "extra", "not in Brenton")

# KJV Apocrypha: 2 Esdras (the Ethiopian Ezra Sutuel is chapters 3-14, the Apocalypse of Ezra)
# and the Prayer of Manasseh.
try:
    kjva = usfm_books(get(KJVA))
    report.append(f"KJV books found: {' '.join(sorted(kjva))}")
    if "2ES" in kjva:
        add("2ES", "2 Esdras (Ezra Sutuel)", "extra", "kjva", kjva["2ES"],
            "The Ethiopian Ezra Sutuel corresponds to chapters 3 to 14.")
    else:
        missing("2 Esdras (Ezra Sutuel)", "extra", "not in the KJV download")
    if "MAN" in kjva:
        add("MAN", "Prayer of Manasseh", "extra", "kjva", kjva["MAN"])
    else:
        missing("Prayer of Manasseh", "extra", "not in the KJV download")
except Exception as e:  # noqa: BLE001
    report.append(f"KJV failed: {e}")
    missing("2 Esdras (Ezra Sutuel)", "extra", f"download failed: {e}")
    missing("Prayer of Manasseh", "extra", f"download failed: {e}")


# 1 Enoch (OSIS)
def osis_chapters(xml: str) -> list[list[str]]:
    chapters: dict[int, dict[int, str]] = {}
    # Milestone or container verses: take the text between a verse start and the next one.
    marks = list(re.finditer(r'<verse[^>]*(?:osisID|sID)="[^"]*?\.(\d+)\.(\d+)"[^>]*?/?>', xml))
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(xml)
        body = xml[m.end():end]
        body = re.sub(r"<note.*?</note>", "", body, flags=re.S)
        body = re.sub(r"<title.*?</title>", "", body, flags=re.S)
        body = re.sub(r"<[^>]+>", " ", body)
        chapters.setdefault(int(m.group(1)), {})[int(m.group(2))] = clean(body)
    out = []
    for c in range(1, max(chapters) + 1 if chapters else 1):
        vs = chapters.get(c, {})
        out.append([vs.get(v, "") for v in range(1, max(vs) + 1)] if vs else [])
    return out


try:
    found = None
    for path in ["1-enoch.osis.xml", "1enoch.xml", "1-enoch.xml", "enoch.xml", "1En.xml"]:
        try:
            found = get(ENOCH + path).decode("utf-8")
            report.append(f"Enoch file: {path}")
            break
        except Exception:  # noqa: BLE001
            continue
    if found is None:
        raise RuntimeError("no Enoch file at the expected paths")
    add("ENO", "1 Enoch", "extra", "charles-enoch", osis_chapters(found))
except Exception as e:  # noqa: BLE001
    missing("1 Enoch", "extra", f"source failed: {e}")


# Jubilees (sacred-texts HTML, one page per chapter: jub00.htm is the contents)
def jubilees() -> list[list[str]]:
    toc = get(JUBILEES + "index.htm").decode("latin-1")
    pages = sorted(set(re.findall(r'href="(jub\d+\.htm)"', toc)))
    report.append(f"Jubilees pages: {len(pages)}")
    chapters: dict[int, list[str]] = {}
    for p in pages:
        page = get(JUBILEES + p).decode("latin-1")
        page = re.sub(r"(?is)<(script|style).*?</\1>", "", page)
        text = html.unescape(re.sub(r"<[^>]+>", " ", page))
        for mc in re.finditer(r"CHAPTER\s+([IVXLC]+)\.?(.*?)(?=CHAPTER\s+[IVXLC]+\.?|$)", text, re.S):
            n = roman(mc.group(1))
            body = re.sub(r"\[p\.\s*\d+\]|Next:.*|Previous.*|Index.*", " ", mc.group(2))
            # Verses are numbered "1. In the first year ..."
            vs = re.split(r"(?:(?<=\s)|^)(\d{1,3})\.\s", body)
            verses: dict[int, str] = {}
            for i in range(1, len(vs) - 1, 2):
                verses[int(vs[i])] = clean(vs[i + 1])
            if verses:
                chapters[n] = [verses.get(v, "") for v in range(1, max(verses) + 1)]
    return [chapters.get(c, []) for c in range(1, max(chapters) + 1)] if chapters else []


def roman(s: str) -> int:
    vals = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}
    total = 0
    for i, ch in enumerate(s):
        v = vals[ch]
        total += -v if i + 1 < len(s) and vals[s[i + 1]] > v else v
    return total


try:
    add("JUB", "Jubilees", "extra", "charles-jubilees", jubilees())
except Exception as e:  # noqa: BLE001
    missing("Jubilees", "extra", f"source failed: {e}")


# Wikisource community translations (CC BY-SA), only if the page says so.
def wikisource(title: str) -> tuple[str, str] | None:
    q = urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext", "format": "json", "redirects": 1})
    try:
        data = json.loads(get(f"{WIKISOURCE}?{q}"))
    except Exception as e:  # noqa: BLE001
        report.append(f"Wikisource {title}: {e}")
        return None
    if "error" in data:
        report.append(f"Wikisource {title}: {data['error'].get('info')}")
        return None
    return data["parse"]["title"], data["parse"]["wikitext"]["*"]


import urllib.parse  # noqa: E402

for title in ["Translation:1 Meqabyan", "Translation:2 Meqabyan", "Translation:3 Meqabyan",
              "Translation:4 Baruch", "Translation:Paralipomena of Jeremiah"]:
    got = wikisource(title)
    if got:
        real, text = got
        (WORK / (real.replace(":", "_").replace(" ", "_") + ".wiki")).write_text(text)
        lic = re.findall(r"\{\{\s*(?:Translation license|license|PD-[^|}]*|CC-[^|}]*)[^}]*\}\}", text, re.I)
        report.append(f"Wikisource {real}: {len(text)} chars; license tags: {lic[:4]}")

for name, why in [
    ("1 Meqabyan", "no public-domain English translation found (checked Wikisource; see report)"),
    ("2 Meqabyan", "no public-domain English translation found"),
    ("3 Meqabyan", "no public-domain English translation found"),
    ("4 Baruch (Paralipomena of Jeremiah)", "no public-domain English text found in a usable form"),
]:
    if not any(b["name"].startswith(name.split(" (")[0]) for b in index["books"]):
        missing(name, "extra", why)

for name in ["Sinodos", "Book of the Covenant", "Ethiopic Clement", "Didascalia"]:
    missing(name, "broader", "part of the broader Ethiopian canon; no free English text in a usable form")

(OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))
(WORK / "report.md").write_text("\n".join(report) + "\n")
print("\n".join(report))
