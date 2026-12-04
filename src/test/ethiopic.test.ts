import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "@/data/bible";
import { cleanVerse, hebrewPsalm, type EthiopicIndex } from "@/data/ethiopic";

const root = join(__dirname, "..", "..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });

describe("Ethiopian canon reference", () => {
  it("is never one of the app's Bible translations", () => {
    expect(Object.keys(TRANSLATIONS)).toEqual(["drc", "cpdv"]);
  });

  it("is read only by the reference reader, the More page and Settings", () => {
    const allowed = [
      "routes/more.ethiopic.tsx",
      "routes/more.index.tsx",
      "routes/more.settings.tsx",
    ];
    const users = files(join(root, "src"))
      .filter(
        (f) => /\.(ts|tsx)$/.test(f) && !f.includes("/test/") && !f.endsWith("routeTree.gen.ts"),
      )
      .filter((f) => /@\/data\/ethiopic|ethiopic\//.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(join(root, "src").length + 1))
      .filter((f) => f !== "data/ethiopic.ts");
    expect(users.sort()).toEqual(allowed.sort());
  });

  it("ships a valid library, with extra-canonical books marked", () => {
    const dir = join(root, "public", "ethiopic");
    const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as EthiopicIndex;
    for (const b of index.books) {
      expect(["shared", "extra"]).toContain(b.group);
      expect(index.sources[b.source]).toBeTruthy();
      const text = JSON.parse(readFileSync(join(dir, `${b.id}.json`), "utf8")) as string[][];
      expect(text.length).toBe(b.chapters);
      expect(text.flat().some(Boolean)).toBe(true);
    }
    const extra = index.books.filter((b) => b.group === "extra").map((b) => b.id);
    expect(extra).toEqual(expect.arrayContaining(["ENO", "JUB", "1ES", "2ES", "MAN", "PS151"]));
    expect(index.books.find((b) => b.id === "ENO")?.chapters).toBe(108);
    expect(index.books.find((b) => b.id === "GEN")?.group).toBe("shared");
  });

  it("maps Greek psalm numbers and strips footnote marks", () => {
    expect(hebrewPsalm(22)).toBe("23");
    expect(hebrewPsalm(9)).toBe("9-10");
    expect(hebrewPsalm(150)).toBe("150");
    expect(cleanVerse("There * dwelt a man")).toBe("There dwelt a man");
  });
});
