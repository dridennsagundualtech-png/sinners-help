import { planById } from "@/data/plans";
import { daysToRead, finishDay, nextDay, beginPlan, readingsLabel } from "@/lib/plans-store";
import { REMINDERS, REMINDER_IDS, dueReminders, plannedReminders } from "@/lib/reminders";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { readLocal } from "@/lib/storage";
import { practicesOn } from "@/lib/streak";

const ALL: Settings = {
  ...DEFAULT_SETTINGS,
  reminder: "07:00",
  alarms: { angelus: "12:00", mercy: "15:00", rosary: "19:00", night: "21:30" },
};
beforeEach(() => localStorage.clear());

describe("reminders", () => {
  it("fits under Android's 500 alarms, each with its own id", () => {
    const all = plannedReminders(ALL, new Date(2027, 0, 1, 6), []);
    expect(all).toHaveLength(300);
    expect(new Set(all.map((p) => p.id)).size).toBe(300);
    expect(all.every((p) => REMINDER_IDS.includes(p.id))).toBe(true);
  });

  it("keeps the ids of the daily reminder that older versions scheduled", () => {
    expect(REMINDER_IDS.slice(0, 60)).toEqual(Array.from({ length: 60 }, (_, i) => 1000 + i));
  });

  it("asks for the Regina Caeli from Easter Sunday to Pentecost, else the Angelus", () => {
    // Easter 2027 is March 28, Pentecost May 16.
    const on = { ...DEFAULT_SETTINGS, alarms: { angelus: "12:00" } };
    const route = new Map(
      [new Date(2027, 2, 20, 8), new Date(2027, 4, 10, 8)].flatMap((from) =>
        plannedReminders(on, from, []).map((p) => [
          `${p.at.getMonth() + 1}-${p.at.getDate()}`,
          p.route,
        ]),
      ),
    );
    expect(route.get("3-27")).toBe("/prayers/angelus");
    expect(route.get("3-28")).toBe("/prayers/regina-caeli");
    expect(route.get("5-16")).toBe("/prayers/regina-caeli");
    expect(route.get("5-17")).toBe("/prayers/angelus");
  });

  it("does not ask today for what is already prayed, but does tomorrow", () => {
    const from = new Date(2027, 0, 1, 6);
    const days = plannedReminders(ALL, from, ["rosary"])
      .filter((p) => p.route === "/rosary")
      .map((p) => p.at.getDate());
    expect(days[0]).toBe(2);
  });

  it("off means none", () => {
    expect(plannedReminders(DEFAULT_SETTINGS, new Date(), [])).toEqual([]);
  });

  it("in a browser, shows each one once a day", () => {
    const now = new Date(2027, 0, 1, 15, 5);
    expect(dueReminders(ALL, now, {}, []).map((r) => r.id)).toEqual(["daily", "angelus", "mercy"]);
    expect(dueReminders(ALL, now, { daily: "2027-01-01" }, ["chaplet"]).map((r) => r.id)).toEqual([
      "angelus",
    ]);
    expect(REMINDERS).toHaveLength(5);
  });
});

describe("reading plans", () => {
  const plan = planById("gospels-30")!;
  it("shows a plan once begun, and moves on when a day is done, with Undo", () => {
    expect(daysToRead(readLocal("sc.plans", {}))).toEqual([]);
    beginPlan(plan.id);
    const [first] = daysToRead(readLocal("sc.plans", {}));
    expect(first).toMatchObject({ day: 0 });
    let undo = () => {};
    window.addEventListener(
      "sc-toast",
      (e) => (undo = (e as CustomEvent<{ action: { run: () => void } }>).detail.action.run),
      { once: true },
    );
    finishDay(first!);
    expect(nextDay(plan, readLocal("sc.plans", {}))?.day).toBe(1);
    expect(practicesOn(new Date())).toContain("reading");
    undo();
    expect(nextDay(plan, readLocal("sc.plans", {}))?.day).toBe(0);
    expect(practicesOn(new Date())).not.toContain("reading");
  });
  it("names the chapters of a day", () => {
    expect(
      readingsLabel([
        { book: "ISA", chapter: 65 },
        { book: "ISA", chapter: 66 },
        { book: "JHN", chapter: 1 },
      ]),
    ).toBe("Isaiah 65–66, John 1");
  });
});
