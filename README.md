# Sinner's Help

A Catholic Bible and prayer app for Android that works fully offline.

Download page: https://dridennsagundualtech-png.github.io/sinners-help/ (source in `site/`, published by `.github/workflows/sinners-help-site.yml`; the Download button finds the newest `sinners-help-build-N` release by itself).

- **Today**: what today's Mass is about, its readings, the verse of the day with a way to live it, today's Rosary mysteries, and your plan of life.
- **Mass**: every day's readings from the General Roman Calendar (Sundays, weekdays, feasts and saints), with the full text from the bundled Bible. Browse other days.
- **Rosary**: bead by bead, with the mysteries of the day, a Scripture verse and fruit for each mystery, optional Litany and Prayer to Saint Michael, guided read-aloud.
- **Bible**: all 73 books in two public-domain Catholic translations (Douay-Rheims, Catholic Public Domain Version), search, highlights, bookmarks, notes, reading plans.
- **Prayers**: Divine Mercy Chaplet on the beads, a Confession guide with an examination of conscience, a night examination, common prayers, and guides on the plan of life, holiness in work, mortal and venial sin, the precepts, fasting, the sacraments, holy days and the works of mercy.
- **Languages and voices**: English or Tagalog (Settings), with traditional Philippine Tagalog prayers; offline AI read-aloud voices (Grace, Gabriel, Alan) for English with read-along highlighting and tap-to-jump and the phone's Filipino voice for Tagalog.
- **Ask Scripture**: describe what you are going through (English or Tagalog) and get the passages that speak to it, found on the phone by meaning and by words, with practices to pray (Rosary, Confession, Divine Mercy) and an optional written reflection by a small AI that runs on the phone (one-time 220 MB download). Nothing you type leaves the phone.
- **Phone**: home-screen widget (today's celebration, verse and mysteries) and a daily reminder notification, both offline.

## Get the APK

GitHub Actions builds it (`.github/workflows/sinners-cure-apk.yml`) on every push to `main` that changes the app. Builds are numbered from 101 on, above the builds made while the app lived in the `neziarei-sage-chart` repository (up to 38), so they install as updates. The APK is on the run page; a commit message containing `[release]` also puts it on a GitHub Release page.

## Develop

```bash
bun install
```

```bash
bun run dev
```

```bash
bun run test
```

Android: `bun run android:sync`, then open `android/` in Android Studio.

## Data

| Folder / file                                                | Source                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `public/bible/drc`, `public/bible/cpdv`                      | [scrollmapper/bible_databases](https://github.com/scrollmapper/bible_databases) (public domain texts), converted with `scripts/build-bible.mjs`                                                                                                                                                  |
| `public/ethiopic` (reference only)                           | Brenton's Septuagint and KJV Apocrypha via [eBible.org](https://ebible.org), R. H. Charles's 1 Enoch and Jubilees via [scrollmapper/bible_databases_deuterocanonical](https://github.com/scrollmapper/bible_databases_deuterocanonical), all public domain; built by `scripts/ethiopic/build.py` |
| `src/data/lectionary.json`, `src/data/general-calendar.json` | [jayarathina/Tamil-Catholic-Lectionary](https://github.com/jayarathina/Tamil-Catholic-Lectionary) (Unlicense): reading citations and calendar only, converted to English with `scripts/build-lectionary.py`                                                                                      |
| `src/lib/calendar.ts`                                        | Port of RomanCalendar 3.0 from the same project                                                                                                                                                                                                                                                  |
| `src/data/verses.ts`                                         | `scripts/build-verses.py`, text from the bundled Douay-Rheims                                                                                                                                                                                                                                    |

| `public/search/` | Verse meaning vectors (`scripts/build-embeddings.ts`, all-MiniLM-L6-v2) and OpenBible.info cross-references (`scripts/build-related.py`, CC BY) |
| `public/models/minilm/` | all-MiniLM-L6-v2 int8 ONNX (Apache-2.0), downloaded by `scripts/fetch-models.sh`, not kept in git |

See `src/data/README.md` for the file formats and the data kept on the phone.
