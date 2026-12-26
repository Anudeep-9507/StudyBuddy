import { describe, expect, it } from "vitest";
import { closerTo, type AimProgress } from "./closer";
import type { Exam } from "./exam";
import type { Streak, StreakDay } from "./streak";

const TODAY = "2026-12-25";
const gained: StreakDay = { day: TODAY, status: "completed", minutes: 32, freezeEarned: false };
const s = (over: Partial<Streak> = {}): Streak => ({
  streak: 3, longest: 3, totalDays: 3, freezes: 1, freezeProgress: 3, today: TODAY, todaySeconds: 1920, todayDone: true, counting: false, goal: null, days: [gained], ...over,
});
const aim = (exam: Partial<Exam> | null): AimProgress => ({
  exam: exam && { kind: "exam", name: "GATE", date: "2027-02-06", startsOn: "2026-12-01", ...exam },
  today: TODAY,
  before: { days: 10, seconds: 36_000 },
});

describe("closer to", () => {
  it("counts down to the exam and adds today to what came before", () => {
    expect(closerTo(s(), gained, aim({}))).toMatchObject({ kind: "exam", target: "GATE", title: "One day closer to GATE", text: "The big day is 6 Feb 2027.", left: 43, days: 11, minutes: 632 });
  });

  it("knows the last days", () => {
    expect(closerTo(s(), gained, aim({ date: "2026-12-26" }))).toMatchObject({ left: 1, text: "It\u2019s tomorrow. You\u2019ve put in the work." });
    expect(closerTo(s(), gained, aim({ date: TODAY }))).toMatchObject({ left: 0, title: "Today is GATE" });
  });

  it("needs no date for another goal", () => {
    expect(closerTo(s(), gained, aim({ kind: "skill", name: "Speak Spanish", date: null }))).toMatchObject({ left: null, title: "One step closer to \u201cSpeak Spanish\u201d" });
    expect(closerTo(s(), gained, aim({ name: "Joint Entrance Examination Advanced" }))).toMatchObject({ title: "One day closer to your exam", target: "Joint Entrance Examination Advanced" });
    expect(closerTo(s(), gained, aim({ kind: "habit", name: "Read", date: null }))).toMatchObject({ left: null, title: "You kept it going today" });
  });

  it("falls back to the streak goal, and to nothing", () => {
    const goal = { id: 1, days: 7, reachedOn: null };
    expect(closerTo(s({ goal }), gained, aim(null))).toMatchObject({ kind: "streak", left: 4, target: "7 day streak", days: 11 });
    // The exam's day has passed since the page was loaded.
    expect(closerTo(s({ goal }), gained, aim({ date: "2026-12-24" }))).toMatchObject({ kind: "streak" });
    // Still there when the study days couldn't be read.
    expect(closerTo(s({ goal }), gained, null)).toMatchObject({ left: 4, days: null, minutes: null });
    expect(closerTo(s(), gained, aim(null))).toBeNull();
    // Reached today: the trophy tells that.
    expect(closerTo(s({ streak: 7, goal: { ...goal, reachedOn: TODAY } }), gained, aim(null))).toBeNull();
  });

  it("doesn\u2019t count yesterday twice when it was finished just before midnight", () => {
    const late = { ...gained, day: "2026-12-24" };
    expect(closerTo(s({ todayDone: false }), late, aim({}))).toMatchObject({ days: 10, minutes: 600, left: 44 });
  });
});
