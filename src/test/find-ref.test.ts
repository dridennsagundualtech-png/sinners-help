import { describe, expect, it } from "vitest";
import { BOOKS } from "@/data/books";
import { findRefs, refName } from "@/lib/find-ref";

const names = (q: string) => findRefs(q).map(refName);

describe("finding a passage by its reference", () => {
  it.each([
    ["John 3:16", "John 3:16"],
    ["john 3 16", "John 3:16"],
    ["jn 3 16", "John 3:16"],
    ["Jn. 3:16", "John 3:16"],
    ["jn3:16", "John 3:16"],
    ["John 3.16", "John 3:16"],
    ["John 3,16", "John 3:16"],
    ["John chapter 3 verse 16", "John 3:16"],
    ["John 3:16-18", "John 3:16-18"],
    ["John 3:16–18", "John 3:16-18"],
    ["joh 3", "John 3"],
    ["1 john 4:8", "1 John 4:8"],
    ["1jn 4:8", "1 John 4:8"],
    ["I John 4:8", "1 John 4:8"],
    ["First John 4", "1 John 4"],
    ["1 cor 13:4-7", "1 Corinthians 13:4-7"],
    ["1cor13:4", "1 Corinthians 13:4"],
    ["II Samuel 7", "2 Samuel 7"],
    ["2 sam 7:12", "2 Samuel 7:12"],
    ["1 Ch 29:11", "1 Chronicles 29:11"],
    ["Psalm 23", "Psalm 23"],
    ["psalms 23:1", "Psalm 23:1"],
    ["ps 23", "Psalm 23"],
    ["Song of Songs 2:10", "Song of Songs 2:10"],
    ["Song of Solomon 2", "Song of Songs 2"],
    ["Ecclesiasticus 1", "Sirach 1"],
    ["Apocalypse 21:4", "Revelation 21:4"],
    ["rev 21:4", "Revelation 21:4"],
    ["phil 4:13", "Philippians 4:13"],
    ["Gospel of John 1", "John 1"],
    ["Gospel according to St Luke 15", "Luke 15"],
    ["Isaías 9:6", "Isaiah 9:6"],
    // Tagalog names
    ["Juan 3:16", "John 3:16"],
    ["1 Juan 4:8", "1 John 4:8"],
    ["Awit 23", "Psalm 23"],
    ["Mga Awit 23", "Psalm 23"],
    ["Salmo 51", "Psalm 51"],
    ["Awit ni Solomon 2", "Song of Songs 2"],
    ["Mateo 5:3", "Matthew 5:3"],
    ["1 Corinto 13", "1 Corinthians 13"],
    ["1 Mga Taga-Corinto 13", "1 Corinthians 13"],
    ["Mga Taga-Roma 8:28", "Romans 8:28"],
    ["Mga Gawa 2", "Acts 2"],
    ["Pahayag 21", "Revelation 21"],
    ["Kawikaan 3:5", "Proverbs 3:5"],
    ["Santiago 1:2", "James 1:2"],
    ["Ebanghelyo ni San Juan 6", "John 6"],
    ["Juan kabanata 3 talata 16", "John 3:16"],
    ["Judas 3", "Jude 1:3"],
    // Books of one chapter are quoted by verse
    ["Jude 5", "Jude 1:5"],
    ["Philemon 6", "Philemon 1:6"],
    ["Jude 1:5", "Jude 1:5"],
  ])("%s", (typed, found) => expect(names(typed)).toEqual([found]));

  it("offers both letters when the number is left out", () =>
    expect(names("corinthians 13")).toEqual(["1 Corinthians 13", "2 Corinthians 13"]));

  it("finds every book by its own name, with and without a chapter", () => {
    for (const b of BOOKS) {
      expect(findRefs(b.name)[0]?.book, b.name).toBe(b.id);
      expect(findRefs(`${b.name} 1`)[0], b.name).toEqual({ book: b.id, ch: 1 });
      expect(findRefs(`${b.name} ${b.chapters}:1`)[0], b.name).toEqual({
        book: b.id,
        ch: b.chapters,
        v: 1,
      });
    }
  });

  it("opens a book by name alone, also typed part way", () => {
    expect(names("Ruth")).toEqual(["Ruth"]);
    expect(names("reve")).toEqual(["Revelation"]);
    expect(names("pahayag")).toEqual(["Revelation"]);
  });

  it("says when a book has no such chapter", () =>
    expect(findRefs("John 25")).toEqual([{ book: "JHN", over: 25 }]));

  it.each([
    "love",
    "love your enemies",
    "forgive",
    "the word was god",
    "judas",
    "song",
    "son",
    "mar",
    "is",
    "am",
    "I am the way",
    "i",
    "3:16",
    "12",
    "",
    "7 loaves",
    "forty days 40",
    "I can't forgive my father",
  ])("leaves a word search alone: %s", (q) => expect(findRefs(q)).toEqual([]));
});
