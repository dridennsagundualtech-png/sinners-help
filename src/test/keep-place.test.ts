// Undo, going back, and names for several verses.
import { createMemoryHistory } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { openAt, verseRuns, versesLabel } from "@/data/bible";
import { pageBefore, trackPages } from "@/lib/back";
import { chooseMysteries } from "@/lib/rosary-store";
import type { ToastMessage } from "@/lib/toast";
import { deleteWithUndo } from "@/lib/undo";

const saved = (key: string) => JSON.parse(localStorage.getItem(key) ?? "null") as unknown;
const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

beforeEach(() => localStorage.clear());

describe("undo after deleting", () => {
  let undo = () => {};
  window.addEventListener("sc-toast", (e) => {
    undo = (e as CustomEvent<ToastMessage>).detail.action?.run ?? (() => {});
  });

  it("puts an item back where it was in a list", () => {
    const list = ["a", "b", "c"].map((id) => ({ id, text: id }));
    save("sc.intentions", list);
    deleteWithUndo("sc.intentions", (id) => id === "b", "Deleted");
    expect(saved("sc.intentions")).toEqual([list[0], list[2]]);
    undo();
    expect(saved("sc.intentions")).toEqual(list);
  });

  it("keeps what was added in between", () => {
    save("sc.highlights", { "JHN.3.16": "yellow", "JHN.3.17": "rose" });
    deleteWithUndo("sc.highlights", () => true, "Deleted");
    save("sc.highlights", { "LUK.1.5": "blue", "JHN.3.17": "green" });
    undo();
    expect(saved("sc.highlights")).toEqual({
      "JHN.3.16": "yellow",
      "LUK.1.5": "blue",
      "JHN.3.17": "green",
    });
  });

  it("says nothing when there is nothing to delete", () => {
    undo = () => expect.unreachable();
    deleteWithUndo("sc.bookmarks", () => true, "Deleted");
    expect(saved("sc.bookmarks")).toBeNull();
  });
});

describe("back links", () => {
  it("lead to the page this one was opened from, past others like it", () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    trackPages(history);
    expect(pageBefore(history)).toBeNull();
    history.push("/bible?q=love");
    history.push("/bible?book=JHN&ch=3");
    history.push("/bible?book=JHN&ch=4");
    const isChapter = (p: string) => p.includes("book=");
    expect(pageBefore(history, isChapter)).toEqual({ page: "/bible?q=love", steps: 2 });
    history.push("/counsel?id=1");
    history.replace("/counsel?id=2");
    expect(pageBefore(history)).toEqual({ page: "/bible?book=JHN&ch=4", steps: 1 });
  });
});

describe("several verses", () => {
  it("are joined where they follow each other, in Bible order", () => {
    expect(verseRuns(["JHN.3.17", "JHN.3.16", "GEN.1.2", "JHN.3.9"])).toEqual([
      ["GEN.1.2"],
      ["JHN.3.9"],
      ["JHN.3.16", "JHN.3.17"],
    ]);
  });
  it("have one name", () => {
    expect(versesLabel(["JHN.3.16"])).toBe("John 3:16");
    expect(versesLabel(["JHN.3.18", "JHN.3.16", "JHN.3.17", "JHN.3.21"])).toBe("John 3:16-18, 21");
    expect(versesLabel(["PSA.23.1", "PSA.24.1", "LUK.1.5"])).toBe(
      "Psalm 23:1; Psalm 24:1; Luke 1:5",
    );
  });
  it("open the Bible at all of them", () => {
    expect(openAt(["JHN.3.16", "JHN.3.17"])).toEqual({ book: "JHN", ch: 3, v: 16, to: 17 });
    expect(openAt(["JHN.3.16"])).toEqual({ book: "JHN", ch: 3, v: 16 });
  });
});

describe("mysteries suggested by Ask Scripture", () => {
  const today = new Date(2026, 11, 24, 20);
  it("leave a Rosary in progress as it is", () => {
    const praying = { set: "joyful", index: 12, day: "2026-12-24", started: true, litany: true };
    save("sc.rosary", praying);
    expect(chooseMysteries("sorrowful", today)).toBe("joyful");
    expect(saved("sc.rosary")).toEqual(praying);
  });
  it("are chosen otherwise, with the litany kept as set", () => {
    save("sc.rosary", { set: "joyful", index: 12, day: "2026-12-20", started: true, litany: true });
    expect(chooseMysteries("sorrowful", today)).toBeNull();
    expect(saved("sc.rosary")).toMatchObject({
      set: "sorrowful",
      index: 0,
      started: false,
      litany: true,
      stMichael: true,
      day: "2026-12-24",
    });
  });
});
