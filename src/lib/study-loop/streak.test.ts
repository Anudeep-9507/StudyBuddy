import { describe, expect, it } from "vitest";
import { GOAL_MINUTES } from "@/lib/onboarding/plan";
import { dayMinutes, freezeLine, isOutside, justFrozen, MIN_GOAL_MINUTES, minutesToGo, monthLater, nextRead, studiedToday, type Streak, type StreakDayStatus } from "./streak";

const streak = (over: Partial<Streak> = {}): Streak => ({
  streak: 4, longest: 9, totalDays: 20, freezes: 1, freezeProgress: 4, today: "2026-12-24",
  todaySeconds: 600, todayDone: false, counting: false, days: [], ...over,
});

describe("streak", () => {
  it("lets today's study run on only while it is counting", () => {
    expect(studiedToday(streak(), 0, 60_000)).toBe(600);
    expect(studiedToday(streak({ counting: true }), 0, 60_000)).toBe(660);
  });

  it("never calls the day done before the database does", () => {
    expect(minutesToGo(streak(), 600)).toBe(20);
    expect(minutesToGo(streak(), 601)).toBe(20);
    expect(minutesToGo(streak(), 5000)).toBe(1);
    expect(minutesToGo(streak({ todayDone: true }), 0)).toBe(0);
  });

  it("reads again every five minutes, and as soon as today should be done", () => {
    expect(nextRead(null)).toBe(300_000);
    expect(nextRead(streak())).toBe(300_000);
    expect(nextRead(streak({ counting: true }))).toBe(300_000);
    expect(nextRead(streak({ counting: true, todaySeconds: 1740 }))).toBe(61_000);
    expect(nextRead(streak({ counting: true, todaySeconds: 1800 }))).toBe(5000);
    expect(nextRead(streak({ counting: true, todaySeconds: 1740, todayDone: true }))).toBe(300_000);
  });

  it("counts towards the daily goal when that is the mode", () => {
    const goal = streak({ mode: "goal", targetMinutes: 120 });
    expect(dayMinutes(streak())).toBe(30);
    expect(minutesToGo(goal, 600)).toBe(110);
    expect(nextRead({ ...goal, counting: true, todaySeconds: 1740 })).toBe(300_000);
    expect(nextRead({ ...goal, counting: true, todaySeconds: 7140 })).toBe(61_000);
  });

  it("keeps a mode for a calendar month", () => {
    expect(monthLater("2026-12-25")).toBe("2027-01-25");
    expect(monthLater("2027-01-31")).toBe("2027-02-28");
    expect(monthLater("2028-01-31")).toBe("2028-02-29");
    expect(monthLater("2027-02-28")).toBe("2027-03-28");
  });

  it("has no daily goal to pick under what a streak day takes", () => {
    expect(Math.min(...GOAL_MINUTES)).toBeGreaterThanOrEqual(MIN_GOAL_MINUTES);
  });

  it("says what the next freeze takes", () => {
    expect(freezeLine({ freezes: 1, freezeProgress: 4 })).toBe("1 more day in a row earns another.");
    expect(freezeLine({ freezes: 0, freezeProgress: 0 })).toBe("5 more days in a row earn another.");
    expect(freezeLine({ freezes: 3, freezeProgress: 2 })).toMatch(/as many as you can/);
  });

  it("finds the days a freeze has just covered", () => {
    const days = (...s: StreakDayStatus[]) => s.map((status, i) => ({ day: `2026-12-${18 + i}`, status, minutes: 0, freezeEarned: false }));
    expect(justFrozen(days("completed", "frozen", "frozen", "open"))).toBe(2);
    expect(justFrozen(days("frozen", "completed", "open"))).toBe(0);
    expect(justFrozen([])).toBe(0);
  });
});

describe("outside the rooms", () => {
  it("matters only while today isn't done", () => {
    expect(isOutside({ outside: true, todayDone: false })).toBe(true);
    expect(isOutside({ outside: true, todayDone: true })).toBe(false);
    expect(isOutside({ todayDone: false })).toBe(false);
    expect(isOutside(null)).toBe(false);
  });
});
