import { describe, expect, it } from "vitest";
import { cardDates, cardOfDay } from "./card";
import { deviceOf } from "./install";

describe("the picture's dates", () => {
  it("are whole, so they still say something next month", () => {
    expect(cardDates("week", "2026-12-21", "2026-12-27")).toBe("21 to 27 Dec 2026");
    expect(cardDates("week", "2026-11-30", "2026-12-06")).toBe("30 Nov to 6 Dec 2026");
    expect(cardDates("week", "2026-12-28", "2027-01-03")).toBe("28 Dec 2026 to 3 Jan 2027");
    expect(cardDates("day", "2026-12-27", "2026-12-27")).toBe("27 Dec 2026");
    expect(cardDates("month", "2026-12-01", "2026-12-31")).toBe("December 2026");
    expect(cardDates("year", "2026-01-01", "2026-12-31")).toBe("2026");
  });
});

describe("a day's picture", () => {
  const day = { day: "2026-12-27", goalMinutes: 60, doneMinutes: 75, subjects: [], slots: 2, slotsDone: 2, left: [], running: false };
  it("fills the ring at the goal and says what was done", () => {
    expect(cardOfDay(day)).toMatchObject({ goal: 1, minutes: 75, facts: ["Daily goal reached", "2 slots done"] });
  });
  it("says nothing about a goal that wasn't reached", () => {
    expect(cardOfDay({ ...day, doneMinutes: 30, slotsDone: 0 })).toMatchObject({ goal: 0.5, facts: [] });
  });
});

describe("which steps to show", () => {
  it("tells an iPad from a Mac", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
    expect(deviceOf(mac, 0)).toBe("mac");
    expect(deviceOf(mac, 5)).toBe("iphone");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 15)", 5)).toBe("android");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10)).toBe("computer");
  });
});
