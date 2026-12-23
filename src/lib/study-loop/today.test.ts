import { describe, expect, it } from "vitest";
import { buildAgenda, buildDaySummary, dayStatus, nextFreeStart, reorderSlots, stepWindow, streakLength, type PlanItem } from "./today";

describe("day summary", () => {
  it("judges pace through the study day", () => {
    expect(dayStatus(0, 240, 9 * 60)).toBe("not-started");
    expect(dayStatus(240, 240, 9 * 60)).toBe("done");
    expect(dayStatus(60, 240, 12 * 60)).toBe("on-track"); // expected ~69, within 30
    expect(dayStatus(30, 240, 18 * 60)).toBe("behind");
  });

  it("counts the streak up to yesterday until today's goal is met", () => {
    const days = [
      { day: "2026-12-16", focusMinutes: 200, goalMinutes: 120 },
      { day: "2026-12-17", focusMinutes: 130, goalMinutes: 120 },
      { day: "2026-12-18", focusMinutes: 120, goalMinutes: 120 },
    ];
    expect(streakLength(days, "2026-12-19")).toBe(3);
    expect(streakLength([...days, { day: "2026-12-19", focusMinutes: 121, goalMinutes: 120 }], "2026-12-19")).toBe(4);
    expect(streakLength([{ day: "2026-12-17", focusMinutes: 500, goalMinutes: 120 }], "2026-12-19")).toBe(0);
  });

  it("leaves out days with a mandatory slot that isn't done", () => {
    const met = { focusMinutes: 130, goalMinutes: 120 };
    const days = [
      { day: "2026-12-16", ...met },
      { day: "2026-12-17", ...met, mandatoryLeft: 1 },
      { day: "2026-12-18", ...met, mandatoryLeft: 0 },
    ];
    expect(streakLength(days, "2026-12-19")).toBe(1);
    // Today still open: the streak up to yesterday stands, and today joins once the slot is done.
    expect(streakLength([...days, { day: "2026-12-19", ...met, mandatoryLeft: 1 }], "2026-12-19")).toBe(1);
    expect(streakLength([...days, { day: "2026-12-19", ...met, mandatoryLeft: 0 }], "2026-12-19")).toBe(2);
  });

  it("uses the student's time zone and sums today's sessions", () => {
    // 19:00 UTC on the 19th is 00:30 on the 20th in Kolkata.
    const s = buildDaySummary({
      now: new Date("2026-12-19T19:00:00Z"),
      timeZone: "Asia/Kolkata",
      goalMinutes: 120,
      sessions: [
        { focusSeconds: 1500, ended: true },
        { focusSeconds: 659, ended: false },
      ],
      history: [],
    });
    expect(s.doneMinutes).toBe(35);
    // 30 minutes past midnight there: early in the day, so not behind. By 19:00 UTC's own clock it would be.
    expect(s.status).toBe("on-track");
  });
});

describe("agenda", () => {
  const item = (id: string, startTime: string | null, status: PlanItem["status"] = "planned"): PlanItem => ({
    id,
    kind: "session",
    title: id,
    startTime,
    durationMinutes: 50,
    status,
  });

  it("orders by time, untimed last, and marks now and next", () => {
    const agenda = buildAgenda(
      [item("late", "20:00:00"), item("loose", null), item("early", "07:00:00", "done"), item("mid", "18:30:00")],
      "mid",
    );
    expect(agenda.map((a) => [a.id, a.time, a.status, a.duration])).toEqual([
      ["early", "7:00 AM", "done", "50 min"],
      ["mid", "6:30 PM", "now", "50 min"],
      ["late", "8:00 PM", "next", "50 min"],
      ["loose", "", "planned", "50 min"],
    ]);
  });

  it("gives skipped slots a note", () => {
    expect(buildAgenda([item("a", "09:00", "skipped")])[0].note).toBe("Skipped");
  });
});

describe("reorderSlots", () => {
  const slot = (id: string, startTime: string | null, durationMinutes: number | null) => ({ id, startTime, durationMinutes });

  it("keeps the day's start and gaps while slots follow their own lengths", () => {
    const day = [slot("a", "09:00:00", 25), slot("b", "09:30:00", 90), slot("c", "11:00:00", 60)];
    expect(reorderSlots(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "10:35", "11:00"]);
  });

  it("gives an untimed slot a time only when it moves ahead of a timed one", () => {
    const day = [slot("a", "09:00", 60), slot("b", null, 30), slot("c", null, null)];
    expect(reorderSlots(day, ["a", "c", "b"]).map((b) => b.startTime)).toEqual(["09:00", null, null]);
    expect(reorderSlots(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "09:30", null]);
  });
});

describe("nextFreeStart", () => {
  const at = (startTime: string | null, durationMinutes: number) => ({ startTime, durationMinutes });

  it("rounds the current time up when the day is free", () => {
    expect(nextFreeStart([], 50, 17 * 60 + 2)).toBe("17:05");
    expect(nextFreeStart([at("09:00", 60), at(null, 30)], 50, 17 * 60)).toBe("17:00");
  });

  it("takes the first gap that is long enough, else goes after the last slot", () => {
    const day = [at("19:00:00", 60), at("17:00:00", 52), at("18:20:00", 20)];
    expect(nextFreeStart(day, 25, 17 * 60 + 10)).toBe("17:55");
    expect(nextFreeStart(day, 50, 17 * 60 + 10)).toBe("20:00");
    expect(nextFreeStart(day, 10, 16 * 60)).toBe("16:00");
  });

  it("starts another day at 9 AM, or after what is already on it", () => {
    expect(nextFreeStart([], 50, null)).toBe("09:00");
    expect(nextFreeStart([at("07:00", 50)], 50, null)).toBe("07:50");
  });

  it("has no answer when the day is over", () => {
    expect(nextFreeStart([], 25, 23 * 60 + 58)).toBeNull();
    expect(nextFreeStart([at("23:00", 90)], 25, 22 * 60 + 50)).toBeNull();
  });
});

describe("stepWindow", () => {
  it("shows everything that fits, else the slot in turn with the one before it", () => {
    expect(stepWindow(4, 6, 1)).toEqual({ from: 0, to: 4 });
    expect(stepWindow(9, 5, 0)).toEqual({ from: 0, to: 5 });
    expect(stepWindow(9, 5, 3)).toEqual({ from: 2, to: 7 });
    expect(stepWindow(9, 5, 8)).toEqual({ from: 4, to: 9 });
    expect(stepWindow(9, 0, 3)).toEqual({ from: 3, to: 4 });
  });
});
