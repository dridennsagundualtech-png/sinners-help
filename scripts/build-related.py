"""Builds related verses (cross-references) for the "Go deeper" view of Ask Scripture.

Source: OpenBible.info cross references (CC BY), as SQLite files in
https://github.com/scrollmapper/bible_databases (formats/sqlite/extras/cross_references_*.db).
They use English (KJV) numbering; this converts psalm verses (titles counted as verses, as in the
bundled Bibles), Joel and Malachi, and keeps the 5 best-voted references of each verse.

Writes public/search/related.bin, in the verse order of public/search/keys.bin:
  Uint32 offsets[count + 1]   targets of verse i are entries offsets[i] .. offsets[i+1]-1
  Uint16 targets[n]           verse index (row of keys.bin) where the reference starts
  Uint8  lengths[n]           extra verses in the reference (0 = one verse), at most 9
(the three arrays are written one after the other; see src/data/README.md)

Usage: python3 scripts/build-related.py <folder with cross_references_*.db>
"""

import glob
import json
import sqlite3
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
TOP = 5
MIN_VOTES = 5

NAMES = {
    "Genesis": "GEN", "Exodus": "EXO", "Leviticus": "LEV", "Numbers": "NUM", "Deuteronomy": "DEU", "Joshua": "JOS",
    "Judges": "JDG", "Ruth": "RUT", "1 Samuel": "1SA", "2 Samuel": "2SA", "1 Kings": "1KI", "2 Kings": "2KI",
    "1 Chronicles": "1CH", "2 Chronicles": "2CH", "Ezra": "EZR", "Nehemiah": "NEH", "Esther": "EST", "Job": "JOB",
    "Psalms": "PSA", "Proverbs": "PRO", "Ecclesiastes": "ECC", "Song of Solomon": "SNG", "Isaiah": "ISA",
    "Jeremiah": "JER", "Lamentations": "LAM", "Ezekiel": "EZK", "Daniel": "DAN", "Hosea": "HOS", "Joel": "JOL",
    "Amos": "AMO", "Obadiah": "OBA", "Jonah": "JON", "Micah": "MIC", "Nahum": "NAM", "Habakkuk": "HAB",
    "Zephaniah": "ZEP", "Haggai": "HAG", "Zechariah": "ZEC", "Malachi": "MAL", "Matthew": "MAT", "Mark": "MRK",
    "Luke": "LUK", "John": "JHN", "Acts": "ACT", "Romans": "ROM", "1 Corinthians": "1CO", "2 Corinthians": "2CO",
    "Galatians": "GAL", "Ephesians": "EPH", "Philippians": "PHP", "Colossians": "COL", "1 Thessalonians": "1TH",
    "2 Thessalonians": "2TH", "1 Timothy": "1TI", "2 Timothy": "2TI", "Titus": "TIT", "Philemon": "PHM",
    "Hebrews": "HEB", "James": "JAS", "1 Peter": "1PE", "2 Peter": "2PE", "1 John": "1JN", "2 John": "2JN",
    "3 John": "3JN", "Jude": "JUD", "Revelation": "REV",
}
# Same table as scripts/build-lectionary.py: Douay-Rheims psalm verses minus English (KJV) ones.
PSALM_OFFSET = [0, 1, 1, 2, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1,
                1, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 2, 2, 1, 2, 1, 0, 1, 1, 1, 2,
                1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 0,
                0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]


def convert(book, c, v):
    if book == "PSA":
        return c, v + PSALM_OFFSET[c - 1]
    if book == "MAL" and c == 4:
        return 3, v + 18
    if book == "JOL":
        if c == 2 and v >= 28:
            return 3, v - 27
        if c == 3:
            return 4, v
    return c, v


def main():
    meta = json.loads((ROOT / "public/search/meta.json").read_text())
    books = meta["books"]
    keys = (ROOT / "public/search/keys.bin").read_bytes()
    count = meta["count"]
    index = {}
    for i in range(count):
        b, c, v = struct.unpack_from("<HHH", keys, i * 6)
        index[(books[b], c, v)] = i

    best = {}
    for path in sorted(glob.glob(str(SRC / "cross_references_*.db"))):
        con = sqlite3.connect(path)
        rows = con.execute(
            "select from_book, from_chapter, from_verse, to_book, to_chapter, to_verse_start, to_verse_end, votes "
            "from cross_references where votes >= ?",
            (MIN_VOTES,),
        )
        for fb, fc, fv, tb, tc, ts, te, votes in rows:
            if fb not in NAMES or tb not in NAMES:
                continue
            fbook, tbook = NAMES[fb], NAMES[tb]
            src = index.get((fbook, *convert(fbook, fc, fv)))
            c2, s2 = convert(tbook, tc, ts)
            dst = index.get((tbook, c2, s2))
            if src is None or dst is None or src == dst:
                continue
            length = max(0, min(9, (te or ts) - ts))
            best.setdefault(src, []).append((votes, dst, length))

    offsets, targets, lengths = [0], [], []
    for i in range(count):
        seen, refs = set(), []
        bi, ci, vi = struct.unpack_from("<HHH", keys, i * 6)
        for votes, dst, length in sorted(best.get(i, []), reverse=True):
            bd, cd, vd = struct.unpack_from("<HHH", keys, dst * 6)
            near = bd == bi and cd == ci and abs(vd - vi) <= 2  # the next verse says little new
            if dst in seen or near:
                continue
            seen.add(dst)
            refs.append((votes, dst, length))
            if len(refs) == TOP:
                break
        for _, dst, length in refs:
            targets.append(dst)
            lengths.append(length)
        offsets.append(len(targets))

    out = ROOT / "public/search/related.bin"
    with out.open("wb") as f:
        f.write(struct.pack(f"<{len(offsets)}I", *offsets))
        f.write(struct.pack(f"<{len(targets)}H", *targets))
        f.write(bytes(lengths))
    print(f"{len(targets)} references for {sum(1 for i in range(count) if i in best)} verses -> {out}")


main()
