// Things that go by the day, and what must not be lost: found by using the app, kept fixed here.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BeadPrayer } from "@/components/bead-prayer";
import { Toaster } from "@/components/app-ui";
import { VerseActions, useVersePicks, type VersePicks } from "@/components/verse-actions";
import { closeTopLayer } from "@/lib/back";
import { chapletSteps } from "@/lib/steps";
import { resolutionFor } from "@/lib/resolution";
import { isOver } from "@/lib/unfinished";

const saved = (key: string) => JSON.parse(localStorage.getItem(key) ?? "null") as unknown;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the day turns while the app stays open", () => {
  async function open(at: Date) {
    vi.useFakeTimers();
    vi.setSystemTime(at);
    vi.resetModules();
    const { useTodayKey } = await import("@/lib/now");
    const Day = () => <p>{useTodayKey()}</p>;
    render(<Day />);
  }

  it("at midnight, on its own", async () => {
    await open(new Date(2026, 11, 24, 23, 59, 50));
    expect(screen.getByText("2026-12-24")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(15_000));
    expect(screen.getByText("2026-12-25")).toBeInTheDocument();
  });

  it("when the phone slept through midnight and the app is opened again", async () => {
    await open(new Date(2026, 11, 24, 21, 0));
    vi.setSystemTime(new Date(2026, 11, 25, 7, 0));
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(screen.getByText("2026-12-25")).toBeInTheDocument();
  });
});

describe("the resolution of the night examination", () => {
  const r = { date: "2026-12-24", text: "Be patient at breakfast" };
  it("shows that night and the next day, then it is over", () => {
    expect(resolutionFor(r, new Date(2026, 11, 24))).toBe(r);
    expect(resolutionFor(r, new Date(2026, 11, 25))).toBe(r);
    expect(resolutionFor(r, new Date(2026, 11, 26))).toBeNull();
    expect(resolutionFor(null, new Date(2026, 11, 24))).toBeNull();
  });
});

describe("a Rosary or chaplet left part way", () => {
  const at = new Date(2026, 11, 24, 23, 50).getTime();
  const later = (hours: number) => at + hours * 3_600_000;
  it("is kept until the end of the day", () =>
    expect(isOver({ day: "2026-12-24", at }, "2026-12-24", false, later(9))).toBe(false));
  it("carries on when it is still being prayed at midnight", () =>
    expect(isOver({ day: "2026-12-24", at }, "2026-12-25", false, later(0.5))).toBe(false));
  it("starts fresh the next morning", () =>
    expect(isOver({ day: "2026-12-24", at }, "2026-12-25", false, later(8))).toBe(true));
  it("starts fresh on another day once finished", () =>
    expect(isOver({ day: "2026-12-24", at }, "2026-12-25", true, later(0.5))).toBe(true));
  it("starts fresh when an older version saved no time", () =>
    expect(isOver({ day: "2026-12-24" }, "2026-12-25", false, later(1))).toBe(true));
});

describe("bead prayer", () => {
  const steps = chapletSteps();
  const props = {
    steps,
    doneLabel: "Chaplet prayed",
    pathItem: "chaplet",
    day: new Date(2026, 11, 24),
    shareMessage: "",
  } as const;

  it("is ticked for the day it was begun when the last step is taken", () => {
    render(<BeadPrayer {...props} index={steps.length - 1} onIndex={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(saved("sc.path")).toEqual({ "2026-12-24": ["chaplet"] });
  });

  it("does not tick itself when a finished one is opened again", () => {
    render(<BeadPrayer {...props} index={steps.length} onIndex={() => {}} />);
    expect(screen.getByText("Chaplet prayed")).toBeInTheDocument();
    expect(saved("sc.path")).toBeNull();
  });
});

describe("a note being typed", () => {
  const john = (v: number) => ({ key: `JHN.3.${v}`, text: `Verse ${v}` });
  let picks: VersePicks;
  function Page() {
    picks = useVersePicks();
    return <VerseActions sel={picks} />;
  }
  const tap = (v: number) => act(() => picks.tap(john(v)));
  const type = (text: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Note" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  };

  it("stays with its verse when another verse is tapped", () => {
    render(<Page />);
    tap(3);
    type("Born again");
    tap(5);
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Born again" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("John 3:5")).toBeInTheDocument();
  });

  it("is saved when the panel is closed before Save note", () => {
    render(<Page />);
    tap(3);
    type("Born again");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Born again" });
  });

  it("is saved when the phone's Back button closes the editor", () => {
    render(<Page />);
    tap(3);
    type("Born again");
    act(() => void closeTopLayer());
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Born again" });
    expect(screen.getByText("John 3:3")).toBeInTheDocument();
    act(() => void closeTopLayer());
    expect(screen.queryByText("John 3:3")).toBeNull();
    expect(closeTopLayer()).toBe(false);
  });

  it("is dropped by Cancel, which keeps the old note", () => {
    localStorage.setItem("sc.notes", JSON.stringify({ "JHN.3.3": "Old note" }));
    const { unmount } = render(<Page />);
    tap(3);
    type("Something else");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    unmount();
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Old note" });
  });

  it("deletes the note when emptied, with Undo", () => {
    localStorage.setItem("sc.notes", JSON.stringify({ "JHN.3.3": "Old note", "JHN.3.5": "5" }));
    render(
      <>
        <Page />
        <Toaster />
      </>,
    );
    tap(3);
    type("");
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(saved("sc.notes")).toEqual({ "JHN.3.5": "5" });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(Object.entries(saved("sc.notes") as object)).toEqual([
      ["JHN.3.3", "Old note"],
      ["JHN.3.5", "5"],
    ]);
  });
});

describe("several verses at once", () => {
  it("are highlighted, bookmarked and copied together", () => {
    let picks: VersePicks;
    function Page() {
      picks = useVersePicks();
      return <VerseActions sel={picks} />;
    }
    render(<Page />);
    for (const v of [17, 16, 20]) act(() => picks.tap({ key: `JHN.3.${v}`, text: `Verse ${v}.` }));
    expect(screen.getByText("John 3:16-17, 20")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Highlight yellow" }));
    fireEvent.click(screen.getByRole("button", { name: "Bookmark" }));
    const all = ["JHN.3.17", "JHN.3.16", "JHN.3.20"];
    expect(saved("sc.highlights")).toEqual(Object.fromEntries(all.map((k) => [k, "yellow"])));
    expect(saved("sc.bookmarks")).toEqual(all);
    // A second tap on a verse takes it out; a note is for one verse.
    act(() => picks.tap({ key: "JHN.3.20", text: "" }));
    expect(screen.getByText("John 3:16-17")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Note" })).toBeNull();
  });
});
