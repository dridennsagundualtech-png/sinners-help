import { countOf, isEmptyPhone, makeBackup, readBackup, restore, type Backup } from "@/lib/backup";
import { readLocal, writeLocal } from "@/lib/storage";

const file = (data: object, extra: object = {}) =>
  JSON.stringify({
    app: "sinners-help",
    format: 1,
    savedAt: "2026-12-01T08:00:00Z",
    data,
    ...extra,
  });
const open = (data: object) => {
  const b = readBackup(file(data));
  if (typeof b === "string") throw new Error(b);
  return b as Backup;
};

beforeEach(() => localStorage.clear());

it("a key that isn't saved gives each reader its own fallback", () => {
  expect(readLocal("sc.new", {})).toEqual({});
  expect(readLocal("sc.new", null)).toBeNull();
});

describe("backup", () => {
  it("brings everything back on an empty phone", () => {
    const made = {
      "sc.notes": { "JHN.3.16": "He loved me" },
      "sc.highlights": { "PSA.22.1": "yellow" },
      "sc.bookmarks": ["LUK.1.5"],
      "sc.intentions": [{ id: "17", text: "For Mama", created: "2026-12-01" }],
      "sc.prayedDays": ["2026-12-01"],
      "sc.path": { "2026-12-01": ["rosary"] },
      "sc.plans": { "gospels-30": [0, 1] },
    };
    for (const [k, v] of Object.entries(made)) writeLocal(k, v);
    const text = makeBackup(false);
    localStorage.clear();
    expect(isEmptyPhone()).toBe(true);
    const b = readBackup(text) as Backup;
    restore(b, true);
    for (const [k, v] of Object.entries(made)) expect(readLocal(k, null)).toEqual(v);
  });

  it("never holds Confession ticks, and questions only when chosen", () => {
    writeLocal("sc.confession", ["secret-tick"]);
    writeLocal("sc.counsel", [
      { id: "1", at: "2026-12-01T08:00:00Z", question: "my question", topicIds: [], passages: [] },
    ]);
    expect(makeBackup(false)).not.toMatch(/secret-tick|my question/);
    expect(makeBackup(true)).toContain("my question");
    expect(makeBackup(true)).not.toContain("secret-tick");
  });

  it("adds to the phone, loses neither note, and can be undone", () => {
    writeLocal("sc.notes", { "JHN.3.16": "mine" });
    writeLocal("sc.bookmarks", ["LUK.1.5"]);
    const before = { ...localStorage };
    const undo = restore(
      open({
        "sc.notes": { "JHN.3.16": "theirs", "PSA.22.1": "new" },
        "sc.bookmarks": ["LUK.1.5", "MAT.5.3"],
        "sc.plans": { "gospels-30": [2] },
      }),
      false,
    );
    expect(readLocal("sc.notes", {})).toEqual({ "JHN.3.16": "mine\n\ntheirs", "PSA.22.1": "new" });
    expect(readLocal<string[]>("sc.bookmarks", []).sort()).toEqual(["LUK.1.5", "MAT.5.3"]);
    undo();
    expect({ ...localStorage }).toEqual(before);
  });

  it("restoring the same copy twice changes nothing more", () => {
    const b = open({
      "sc.notes": { "JHN.3.16": "theirs" },
      "sc.intentions": [{ id: "17", text: "For Mama", created: "2026-12-01" }],
    });
    writeLocal("sc.notes", { "JHN.3.16": "mine" });
    restore(b, false);
    const once = { ...localStorage };
    restore(b, false);
    expect({ ...localStorage }).toEqual(once);
  });

  it("takes only usable values from a damaged or edited file", () => {
    const b = open({
      "sc.notes": { "JHN.3.16": 5, nonsense: "x", "PSA.22.1": "good" },
      "sc.highlights": "broken",
      "sc.bookmarks": [null, "MAT.5.3", {}],
      "sc.intentions": [{ id: 1 }, null],
      "sc.plans": { "gospels-30": [0, 999, "x"], unknown: [1] },
      "sc.settings": { theme: "purple", textScale: 1.3, lang: "tl" },
      "sc.confession": ["x"],
      "other-key": "x",
    });
    expect(b.data["sc.notes"]).toEqual({ "PSA.22.1": "good" });
    expect(b.data["sc.bookmarks"]).toEqual(["MAT.5.3"]);
    expect(b.data["sc.plans"]).toEqual({ "gospels-30": [0] });
    expect(b.data["sc.settings"]).toMatchObject({ textScale: 1.3, lang: "tl" });
    expect(b.data["sc.settings"]).not.toHaveProperty("theme");
    expect(b.data).not.toHaveProperty("sc.confession");
    expect(b.data).not.toHaveProperty("other-key");
    expect(countOf(b.data)).toMatchObject({ notes: 1, highlights: 0, intentions: 0, planDays: 1 });
  });

  it("says why a file cannot be used", () => {
    expect(readBackup("hello")).toBe("not-ours");
    expect(readBackup('{"app":"other","data":{}}')).toBe("not-ours");
    expect(readBackup(file({}, { format: 2 }))).toBe("newer");
  });

  it("leaves settings alone unless asked", () => {
    writeLocal("sc.settings", { theme: "dark" });
    const b = open({ "sc.settings": { theme: "light", textScale: 1.5 } });
    restore(b, false);
    expect(readLocal("sc.settings", {})).toEqual({ theme: "dark" });
    restore(b, true);
    expect(readLocal("sc.settings", {})).toMatchObject({ theme: "light", textScale: 1.5 });
  });
});
