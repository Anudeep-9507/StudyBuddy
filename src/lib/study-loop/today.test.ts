import { describe, expect, it } from "vitest";
import { buildAgenda, buildDaySummary, dayStatus, greetingFor, reorderBlocks, streakLength, type PlanItem } from "./today";

describe("day summary", () => {
  it("greets by time of day with the first name", () => {
    expect(greetingFor(9 * 60, "Aarav Shah")).toBe("Good morning, Aarav.");
    expect(greetingFor(19 * 60, "Aarav")).toBe("Good evening, Aarav.");
  });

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

  it("leaves out days with a mandatory block that isn't done", () => {
    const met = { focusMinutes: 130, goalMinutes: 120 };
    const days = [
      { day: "2026-12-16", ...met },
      { day: "2026-12-17", ...met, mandatoryLeft: 1 },
      { day: "2026-12-18", ...met, mandatoryLeft: 0 },
    ];
    expect(streakLength(days, "2026-12-19")).toBe(1);
    // Today still open: the streak up to yesterday stands, and today joins once the block is done.
    expect(streakLength([...days, { day: "2026-12-19", ...met, mandatoryLeft: 1 }], "2026-12-19")).toBe(1);
    expect(streakLength([...days, { day: "2026-12-19", ...met, mandatoryLeft: 0 }], "2026-12-19")).toBe(2);
  });

  it("uses the student's time zone for the date and sums today's sessions", () => {
    // 19:00 UTC on the 19th is 00:30 on the 20th in Kolkata.
    const s = buildDaySummary({
      now: new Date("2026-12-19T19:00:00Z"),
      timeZone: "Asia/Kolkata",
      name: "Asha",
      goalMinutes: 120,
      sessions: [
        { focusSeconds: 1500, ended: true },
        { focusSeconds: 659, ended: false },
      ],
      history: [],
    });
    expect(s.date).toBe("Sunday, 20 December");
    expect(s.greeting).toBe("Good morning, Asha.");
    expect(s.doneMinutes).toBe(35);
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
      ["early", "07:00", "done", "50 min"],
      ["mid", "18:30", "now", "50 min"],
      ["late", "20:00", "next", "50 min"],
      ["loose", "", "planned", "50 min"],
    ]);
  });

  it("gives skipped blocks a note", () => {
    expect(buildAgenda([item("a", "09:00", "skipped")])[0].note).toBe("Skipped");
  });
});

describe("reorderBlocks", () => {
  const block = (id: string, startTime: string | null, durationMinutes: number | null) => ({ id, startTime, durationMinutes });

  it("keeps the day's start and gaps while blocks follow their own lengths", () => {
    const day = [block("a", "09:00:00", 25), block("b", "09:30:00", 90), block("c", "11:00:00", 60)];
    expect(reorderBlocks(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "10:35", "11:00"]);
  });

  it("gives an untimed block a time only when it moves ahead of a timed one", () => {
    const day = [block("a", "09:00", 60), block("b", null, 30), block("c", null, null)];
    expect(reorderBlocks(day, ["a", "c", "b"]).map((b) => b.startTime)).toEqual(["09:00", null, null]);
    expect(reorderBlocks(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "09:30", null]);
  });
});
