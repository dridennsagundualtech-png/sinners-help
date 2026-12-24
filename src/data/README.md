# Sinner's Help content files

All content ships inside the app; nothing is fetched from the internet.

| File                                         | What                                                                                             | Format                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `books.ts`                                   | 73 books, Catholic order                                                                         | `{ id, name, testament: "OT" \| "NT", chapters }`                                                                                                                          |
| `../../public/bible/<drc\|cpdv>/<BOOK>.json` | Scripture text                                                                                   | `[[verse 1, verse 2, ...], ...]`, chapter N at index N-1. Hebrew psalm numbers (as at Mass)                                                                                |
| `bible.ts`                                   | Loads the text above, search, passages                                                           | `usePassage([[BOOK, fromCh, fromV, toCh, toV]])`                                                                                                                           |
| `general-calendar.json`                      | Saints and feasts of the General Roman Calendar                                                  | `[month, day, name, type]`, type: Solemnity, Feast-Lord, Feast, Mem-Mary, Mem, OpMem                                                                                       |
| `lectionary.json`                            | Reading citations by day code                                                                    | `{ dayID: [[type, citation, spans]] }`, type 0 procession, 1 first reading, 2 psalm, 3 second reading, 4 sequence, 6 Gospel; decimals are alternatives                     |
| `celebrations.ts`                            | What each Mass is about                                                                          | by day code or celebration name; season fallbacks                                                                                                                          |
| `verses.ts`                                  | Daily verse rotation                                                                             | `{ ref, key, text, apply }`                                                                                                                                                |
| `prayers.ts`                                 | Prayer texts                                                                                     | `{ id, title, text, listed?, group? }`, `\n` line break, `\n\n` paragraph, `V.`/`R.` and `(directions)` show in red                                                        |
| `rosary.ts`                                  | Mysteries                                                                                        | 4 sets × 5 `{ title, scripture, quote, fruit, meditation }`                                                                                                                |
| `practices.ts`                               | Plan of life and the "Living the faith" guides                                                   | see the types in the file                                                                                                                                                  |
| `confession.ts`                              | Examination of conscience                                                                        | sections of `{ id, text }` (keep ids stable: ticks are saved by id)                                                                                                        |
| `plans.ts`                                   | Reading plans                                                                                    | `days: [[{ book, chapter }]]`                                                                                                                                              |
| `counsel-topics.ts`                          | Ask Scripture situations (lust, anger, anxiety, grief…)                                          | `{ id, title {en, tl}, words[], tl[], verses[] (BOOK.ch.v or BOOK.ch.v-v2), counsel {en, tl}, actions[], weight? }`; plus `CRISIS_WORDS`                                   |
| `counsel-notes.ts`                           | Checked reflections for each situation's verses, shown instead of the AI when a question matches | `COUNSEL_NOTES[topicId] = { notes: { [verseKey]: clause after "… tells you that" }, today: clause after "Today, you can" }`; keys must equal the topic's `verses` (tested) |

## Ask Scripture search data

| File                              | What                                                  | Format                                                                        |
| --------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `../../public/search/meta.json`   | Index description                                     | `{ model, dim: 384, count, text: "cpdv", books: [73 ids in books.ts order] }` |
| `../../public/search/keys.bin`    | Which verse each row is                               | Uint16 × 3 per row: book index, chapter, verse                                |
| `../../public/search/vectors.bin` | Meaning vector of each verse (CPDV text)              | Int8 × 384 per row; value = int8 × scale                                      |
| `../../public/search/scales.bin`  | Scale of each row                                     | Float32 per row                                                               |
| `../../public/search/related.bin` | Cross-references (OpenBible.info, CC BY), 5 per verse | Uint32 offsets[count+1], then Uint16 target rows, then Uint8 extra verses     |
| `../../public/models/minilm/`     | all-MiniLM-L6-v2 int8 ONNX + vocab (not in git)       | downloaded by `scripts/fetch-models.sh`, sha256-pinned                        |

Rebuild: `bash scripts/fetch-models.sh && bun scripts/build-embeddings.ts` (vectors; must use the same model file
the app ships) and `python3 scripts/build-related.py <folder with cross_references_*.db>` (cross-references).

## Ethiopian canon (reference only)

| File                               | What                                                    | Format                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `../../public/ethiopic/index.json` | Books, sources and the books that could not be included | `{ sources, books: [{ id, name, group: "shared" \| "extra", source, chapters, note? }], unavailable: [{ name, group, why }] }` |
| `../../public/ethiopic/<ID>.json`  | One book                                                | chapters of verses, like `public/bible`                                                                                        |

Built from public-domain English texts (Brenton's Septuagint, KJV Apocrypha, R. H. Charles's 1 Enoch and Jubilees) by
`scripts/ethiopic/build.py`, run by the workflow `sinners-cure-ethiopic-data.yml`, which commits the output. It is not a
Bible translation of the app: only `src/data/ethiopic.ts` and the reader `/more/ethiopic` read it, never the Mass,
Rosary, search or Ask Scripture (checked by `src/test/ethiopic.test.ts`). `group: "extra"` books are extra-canonical.

## Data kept on the phone (localStorage)

Every key starts with `sc.`. Keys added by Ask Scripture:

| Key                | What                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sc.counsel`       | Ask Scripture history: `[{ id, at, question, topicIds, passages, reflection?, saved? }]`, newest first, at most 50 unsaved                                    |
| `sc.counselPrefs`  | `{ keep, autoReflect, prepared }`: keep questions on the phone; write AI reflections automatically; use prepared answers (off: the AI answers every question) |
| `sc.ai`            | The downloaded AI model: `{ model, bytes, downloadedAt, source }` (the .gguf itself is in Cache Storage `sc-ai-models`)                                       |
| `sc.ethiopicShown` | `true`/`false`: whether the More page shows the Ethiopian canon reference (default `true`)                                                                    |
| `sc.nativeAi`      | The larger AI from Settings: `{ enabled }` (the .gguf itself is in the Android app's private files, `files/models/`, not in localStorage)                     |

Other keys with a rule attached:

| Key             | What                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sc.rosary`     | `{ set, index, day, at?, started, litany, stMichael }`: `day` is when it was begun, `at` the time of the last step. Starts fresh on another day unless still being prayed (`unfinished.ts`) |
| `sc.chaplet`    | The step reached (a number), with `sc.chapletBegun` `{ day, at }` beside it for the same rule                                                                                               |
| `sc.resolution` | `{ date, text }`: made at the night examination, shown on Today that evening and the next day only (`resolution.ts`)                                                                        |

`sc.plans` is `{ planId: [finished day indexes] }`; an empty list means the plan was begun (it then shows on Today).
`sc.settings.theme` is `"light"`, `"dark"` or `"phone"` (follows the phone; what new installs start with).
`sc.settings.alarms` is `{ angelus?, mercy?, rosary?, night? }`, each `"HH:MM"` or `""` for off (`src/lib/reminders.ts`).

`sc.welcome` is `"open"` until the first-open screen is finished, then `"done"`; missing for people who had the app before it.
`sc.voiceOffer` is `true` once the app has said that natural voices can be downloaded.
`sc.backupAt` is when a copy was last saved (ISO time).

A copy from More > Backup (`src/lib/backup.ts`) is `{ app: "sinners-help", format: 1, savedAt, data }`, `data` holding
localStorage keys as they are. The keys it takes, and how each is checked and merged on restore, are listed in `MADE` and
`CHOICES` there: add any new key that holds something a person made. Never add `sc.confession`.

`sc.bible.last` is `{ book, ch, v? }`: `v` is the verse at the top of the screen when the chapter was left.

Existing keys are unchanged: `sc.settings`, `sc.translation`, `sc.highlights`, `sc.bookmarks`, `sc.notes`, `sc.bible.last`,
`sc.rosary`, `sc.chaplet`, `sc.confession`, `sc.path`, `sc.prayedDays`, `sc.plans`, `sc.intentions`, `sc.resolution`, and others.

Liturgical colors: `"green" | "violet" | "white" | "red" | "rose"` (white shows as gold).
