// Things that go by the day, and what must not be lost: found by using the app, kept fixed here.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BeadPrayer } from "@/components/bead-prayer";
import { VerseActions } from "@/components/verse-actions";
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
  const sheet = (v: number) => (
    <VerseActions
      key={`JHN.3.${v}`}
      vkey={`JHN.3.${v}`}
      label={`John 3:${v}`}
      text="…"
      onClose={() => {}}
    />
  );
  const type = (text: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Note" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  };

  it("stays with its verse when another verse is tapped", () => {
    const { rerender } = render(sheet(3));
    type("Born again");
    rerender(sheet(5));
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Born again" });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("John 3:5")).toBeInTheDocument();
  });

  it("is saved when the panel is closed before Save note", () => {
    const { unmount } = render(sheet(3));
    type("Born again");
    unmount();
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Born again" });
  });

  it("is dropped by Cancel, which keeps the old note", () => {
    localStorage.setItem("sc.notes", JSON.stringify({ "JHN.3.3": "Old note" }));
    const { unmount } = render(sheet(3));
    type("Something else");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    unmount();
    expect(saved("sc.notes")).toEqual({ "JHN.3.3": "Old note" });
  });
});
