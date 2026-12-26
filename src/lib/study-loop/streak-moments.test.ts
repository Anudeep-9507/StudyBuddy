import { describe, expect, it } from "vitest";
import type { Streak, StreakDayStatus } from "./streak";
import type { StreakGoal } from "./streak-goal";
import { asksGoal, firstName, gainedBadge, gainedLine, goalReached, goalReachedLine, markAsked, markGoalReached, markShown, nextMoment, noteStreak, NOTHING_NOTED } from "./streak-moments";

/** A week ending on `today`, whose last days have these statuses. */
function streak(today: string, ...last: StreakDayStatus[]): Streak {
  const all: StreakDayStatus[] = [...Array<StreakDayStatus>(7 - last.length).fill("none"), ...last];
  const end = Date.parse(today);
  const days = all.map((status, i) => ({ day: new Date(end - (6 - i) * 86_400_000).toISOString().slice(0, 10), status, minutes: 30, freezeEarned: false }));
  return { streak: 3, longest: 3, totalDays: 3, freezes: 1, freezeProgress: 0, today, todaySeconds: 0, todayDone: last.at(-1) === "completed", counting: false, days };
}

/** With the day at this place in the week granted. */
const grant = (s: Streak, at: number): Streak => ({ ...s, days: s.days.map((d, i) => (i === at ? { ...d, granted: true } : d)) });

describe("streak moments", () => {
  it("celebrates a day once, when it is completed", () => {
    let noted = noteStreak(streak("2026-12-25", "completed", "open"), NOTHING_NOTED);
    expect(nextMoment(streak("2026-12-25", "completed", "open"), noted)).toBeNull();
    const done = streak("2026-12-25", "completed", "completed");
    noted = noteStreak(done, noted);
    expect(nextMoment(done, noted)).toBe("gained");
    noted = markShown("gained", done, noted);
    expect(nextMoment(done, noteStreak(done, noted))).toBeNull();
  });

  it("says nothing about a day finished on another device", () => {
    const done = streak("2026-12-25", "completed", "completed");
    expect(nextMoment(done, noteStreak(done, NOTHING_NOTED))).toBeNull();
  });

  it("still owes a day finished just before midnight, but not for long", () => {
    const noted = noteStreak(streak("2026-12-25", "open"), NOTHING_NOTED);
    const after = streak("2026-12-26", "completed", "open");
    const owed = noteStreak(after, noted);
    expect(nextMoment(after, owed)).toBe("gained");
    // Reading again before it is shown keeps it.
    expect(nextMoment(after, noteStreak(after, owed))).toBe("gained");
    const later = streak("2026-12-28", "frozen", "completed", "open");
    expect(noteStreak(later, owed).due).toBeNull();
  });

  it("tells about a freeze once, and again when another day is missed", () => {
    const one = streak("2026-12-25", "completed", "frozen", "open");
    let noted = noteStreak(one, NOTHING_NOTED);
    expect(nextMoment(one, noted)).toBe("frozen");
    noted = markShown("frozen", one, noted);
    expect(nextMoment(one, noted)).toBeNull();
    const two = streak("2026-12-26", "completed", "frozen", "frozen", "open");
    expect(nextMoment(two, noteStreak(two, noted))).toBe("frozen");
  });

  it("tells about a granted day once, and doesn\u2019t celebrate it as a day gained", () => {
    const noted = noteStreak(streak("2026-12-24", "open"), NOTHING_NOTED);
    const next = grant(streak("2026-12-25", "completed", "open"), 5);
    const after = noteStreak(next, noted);
    expect(after.due).toBeNull();
    expect(nextMoment(next, after)).toBe("granted");
    expect(nextMoment(next, markShown("granted", next, after))).toBeNull();
  });

  it("tells about a granted day before the freezes after it, and not once a day was studied since", () => {
    const away = grant(streak("2026-12-27", "completed", "frozen", "open"), 4);
    const noted = noteStreak(away, NOTHING_NOTED);
    expect(nextMoment(away, noted)).toBe("granted");
    expect(nextMoment(away, markShown("granted", away, noted))).toBe("frozen");
    const since = grant(streak("2026-12-27", "completed", "completed", "open"), 4);
    expect(nextMoment(since, noteStreak(since, NOTHING_NOTED))).toBeNull();
    const lost = { ...grant(streak("2026-12-27", "completed", "missed", "open"), 4), streak: 0 };
    expect(nextMoment(lost, noteStreak(lost, NOTHING_NOTED))).toBeNull();
  });

  it("shows the freeze before the day that followed it", () => {
    let noted = noteStreak(streak("2026-12-25", "frozen", "open"), NOTHING_NOTED);
    const done = streak("2026-12-25", "frozen", "completed");
    noted = noteStreak(done, noted);
    expect(nextMoment(done, noted)).toBe("frozen");
    expect(nextMoment(done, markShown("frozen", done, noted))).toBe("gained");
  });

  it("calls people by their first name when it fits, and knows a special day", () => {
    expect(firstName("Maya Rao")).toBe("Maya");
    expect(firstName("Venkatanarasimharajuvaripeta")).toBeNull();
    expect(firstName("  ")).toBeNull();
    for (let n = 1; n < 400; n++) {
      expect(gainedLine(n)).not.toContain("{");
      expect(gainedLine(n, "Maya").length).toBeLessThanOrEqual(45);
    }
    expect(gainedBadge({ streak: 1, longest: 1, totalDays: 1 })).toBe("Your first study day");
    expect(gainedBadge({ streak: 7, longest: 7, totalDays: 7 })).toBe("One full week");
    expect(gainedBadge({ streak: 9, longest: 9, totalDays: 30 })).toBe("Your longest streak yet");
    expect(gainedBadge({ streak: 9, longest: 9, totalDays: 9 })).toBeNull();
    expect(gainedBadge({ streak: 1, longest: 6, totalDays: 9 })).toBeNull();
  });

  describe("streak goals", () => {
    const with_ = (s: Streak, goal: StreakGoal | null): Streak => ({ ...s, goal });
    const today = "2026-12-25";
    const open = streak(today, "completed", "open");

    it("asks whoever has none, once a day", () => {
      const s = with_(open, null);
      expect(nextMoment(s, NOTHING_NOTED)).toBe("goal");
      const asked = markAsked(s, NOTHING_NOTED);
      expect(nextMoment(s, asked)).toBeNull();
      expect(nextMoment(with_(streak("2026-12-26", "open"), null), asked)).toBe("goal");
    });

    it("leaves a goal being worked on alone, and says nothing when the database can't tell", () => {
      expect(nextMoment(with_(open, { id: 1, days: 7, reachedOn: null }), NOTHING_NOTED)).toBeNull();
      expect(nextMoment(open, NOTHING_NOTED)).toBeNull();
    });

    it("celebrates a reached goal once, even when it asked earlier that day, then asks daily", () => {
      const s = with_(open, { id: 1, days: 7, reachedOn: today });
      const asked = { ...NOTHING_NOTED, asked: today };
      expect(goalReached(s, asked)).toBe(true);
      expect(asksGoal(s, asked)).toBe(true);
      const cheered = markGoalReached(s, asked);
      expect(nextMoment(s, cheered)).toBeNull();
      const tomorrow = with_(streak("2026-12-26", "open"), s.goal!);
      expect(nextMoment(tomorrow, cheered)).toBe("goal");
      expect(goalReached(tomorrow, cheered)).toBe(false);
    });

    it("starts over with the next goal", () => {
      const seen = markAsked(open, markGoalReached(with_(open, { id: 1, days: 7, reachedOn: today }), NOTHING_NOTED));
      expect(nextMoment(with_(open, { id: 2, days: 14, reachedOn: null }), seen)).toBeNull();
      expect(goalReached(with_(open, { id: 2, days: 14, reachedOn: today }), seen)).toBe(true);
    });

    it("shows the day gained first", () => {
      const goal = { id: 1, days: 7, reachedOn: today };
      const noted = noteStreak(with_(open, { ...goal, reachedOn: null }), NOTHING_NOTED);
      const done = with_(streak(today, "completed", "completed"), goal);
      expect(nextMoment(done, noteStreak(done, noted))).toBe("gained");
    });
  });

  it("always has a line", () => {
    for (const n of [7, 75, 1250]) expect(goalReachedLine(n)).toBeTruthy();
    for (const n of [1, 4, 7, 8, 100, 999]) expect(gainedLine(n)).toBeTruthy();
  });
});
