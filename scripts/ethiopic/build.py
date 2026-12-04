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
KJVA = ["https://ebible.org/Scriptures/eng-kjv_usfm.zip", "https://ebible.org/Scriptures/eng-web_usfm.zip"]
WIKISOURCE = "https://en.wikisource.org/w/api.php"

SOURCES = {
    "brenton": "Sir Lancelot C. L. Brenton, The Septuagint Version of the Old Testament (1844), public domain, via eBible.org",
    "kjva": "King James Version Apocrypha (1611), public domain, via eBible.org",
    "web": "World English Bible, public domain, via eBible.org",
    "charles-enoch": "R. H. Charles, The Book of Enoch (1917), public domain, via scrollmapper/bible_databases_deuterocanonical",
    "charles-jubilees": "R. H. Charles, The Book of Jubilees (1917), public domain, via scrollmapper/bible_databases_deuterocanonical",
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
    if bid == "NEH" and src is None and "EZR" in brenton:
        src = brenton["EZR"]
    if src is None:
        missing(name, "shared", "not in Brenton")
        continue
    chapters = src
    if bid in ("EZR", "NEH") and "NEH" not in brenton and len(brenton.get("EZR", [])) == 23:
        # Brenton's "2 Esdras" is Ezra (1-10) and Nehemiah (11-23) in one book.
        chapters = brenton["EZR"][:10] if bid == "EZR" else brenton["EZR"][10:]
    if bid == "DAN" and "SUS" in brenton and "BEL" in brenton and len(src) == 12:
        # Susanna and Bel and the Dragon are Daniel 13 and 14 in Catholic Bibles.
        chapters = src + [brenton["SUS"][0], brenton["BEL"][0]]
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

# 2 Esdras (the Ethiopian Ezra Sutuel is chapters 3-14, the Apocalypse of Ezra) and, if Brenton
# lacks it, the Prayer of Manasseh: from the King James Apocrypha, else the World English Bible.
apoc: dict = {}
for url, key in zip(KJVA, ["kjva", "web"]):
    try:
        books = usfm_books(get(url))
        report.append(f"{key} books found: {' '.join(sorted(books))}")
        for bid in ("2ES", "MAN"):
            if bid in books and bid not in apoc:
                apoc[bid] = (key, books[bid])
    except Exception as e:  # noqa: BLE001
        report.append(f"{key} failed: {e}")
if "2ES" in apoc:
    add("2ES", "2 Esdras (Ezra Sutuel)", "extra", apoc["2ES"][0], apoc["2ES"][1],
        "The Ethiopian Ezra Sutuel corresponds to chapters 3 to 14.")
else:
    missing("2 Esdras (Ezra Sutuel)", "extra", "not found in the King James or World English downloads")
if "MAN" in brenton:
    add("MAN", "Prayer of Manasseh", "extra", "brenton", brenton["MAN"])
elif "MAN" in apoc:
    add("MAN", "Prayer of Manasseh", "extra", apoc["MAN"][0], apoc["MAN"][1])
else:
    missing("Prayer of Manasseh", "extra", "not found")


# 1 Enoch and Jubilees: R. H. Charles's translations (public domain), as JSON in
# scrollmapper/bible_databases_deuterocanonical. (open-canon/1-enoch-osis was tried first, but its
# 1 Enoch lacks about a third of the verses.)
try:
    import subprocess
    repo = WORK / "deutero"
    if not repo.exists():
        subprocess.run(["git", "clone", "-q", "--depth", "1", "--filter=blob:none", "--sparse",
                        "https://github.com/scrollmapper/bible_databases_deuterocanonical", str(repo)], check=True)
        subprocess.run(["git", "-C", str(repo), "sparse-checkout", "set",
                        "sources/en/1-enoch", "sources/en/book-of-jubilees"], check=True)
    for path, bid, name, src, expect in [("sources/en/1-enoch/1-enoch.json", "ENO", "1 Enoch", "charles-enoch", 108),
                                         ("sources/en/book-of-jubilees/book-of-jubilees.json", "JUB", "Jubilees", "charles-jubilees", 50)]:
        book = json.loads((repo / path).read_text("utf-8"))["books"][0]
        chs: list[list[str]] = []
        for c in sorted(book["chapters"], key=lambda c: c["chapter"]):
            vs = {v["verse"]: clean(v["text"]) for v in c["verses"]}
            chs.append([vs.get(v, "") for v in range(1, max(vs) + 1)] if vs else [])
        empty = [i + 1 for i, ch in enumerate(chs) if not any(ch)]
        report.append(f"{path}: {len(chs)} chapters, {sum(len(c) for c in chs)} verses, empty {empty}")
        if len(chs) != expect or empty:
            missing(name, "extra", f"the free text is incomplete ({len(chs)} chapters, empty {empty})")
        else:
            add(bid, name, "extra", src, chs)
except Exception as e:  # noqa: BLE001
    missing("1 Enoch", "extra", f"source failed: {e}")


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

for term in ["Book of Jubilees", "Jubilees Charles", "Meqabyan", "Paralipomena of Jeremiah", "Rest of the Words of Baruch"]:
    q = urllib.parse.urlencode({"action": "query", "list": "search", "srsearch": term, "srnamespace": "0|114", "srlimit": 8, "format": "json"})
    try:
        hits = json.loads(get(f"{WIKISOURCE}?{q}"))["query"]["search"]
        report.append(f"Wikisource search {term!r}: {[h['title'] for h in hits]}")
    except Exception as e:  # noqa: BLE001
        report.append(f"Wikisource search {term!r}: {e}")

for title in ["Translation:1 Meqabyan", "Translation:2 Meqabyan", "Translation:3 Meqabyan",
              "Translation:4 Baruch", "Translation:Paralipomena of Jeremiah"]:
    got = wikisource(title)
    if got:
        real, text = got
        (WORK / (real.replace(":", "_").replace(" ", "_") + ".wiki")).write_text(text)
        lic = re.findall(r"\{\{\s*(?:Translation license|license|PD-[^|}]*|CC-[^|}]*)[^}]*\}\}", text, re.I)
        templates = sorted(set(re.findall(r"\{\{\s*([^|}\n]+)", text)))
        report.append(f"Wikisource {real}: {len(text)} chars; license tags: {lic[:4]}; templates: {templates[:25]}")
        report.append("    start: " + text[:700].replace("\n", " | "))

MEQ = "no English translation with a clear free licence: the only one online (Wikisource) is marked for deletion"
for name, why in [
    ("1 Meqabyan", MEQ),
    ("2 Meqabyan", MEQ),
    ("3 Meqabyan", MEQ),
    ("4 Baruch (Paralipomena of Jeremiah)", "no public-domain English text found in a usable form"),
]:
    if not any(b["name"].startswith(name.split(" (")[0]) for b in index["books"]):
        missing(name, "extra", why)

for name in ["Sinodos", "Book of the Covenant", "Ethiopic Clement", "Didascalia"]:
    missing(name, "broader", "part of the broader Ethiopian canon; no free English text in a usable form")

(OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1))
(WORK / "report.md").write_text("\n".join(report) + "\n")
print("\n".join(report))
