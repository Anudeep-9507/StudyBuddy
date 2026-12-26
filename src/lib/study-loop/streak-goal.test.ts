import { describe, expect, it } from "vitest";
import { currentGoal, GOAL_CHOICES, goalChoices, goalDay, needsGoal } from "./streak-goal";
import { GOAL_PICK_LINES } from "./streak-moments";

describe("streak goals", () => {
  it("offers the next four, none of them already as good as reached", () => {
    expect(goalChoices(0)).toEqual([7, 14, 30, 50]);
    expect(goalChoices(4)).toEqual([7, 14, 30, 50]);
    expect(goalChoices(5)).toEqual([14, 30, 50, 75]);
    expect(goalChoices(7)).toEqual([14, 30, 50, 75]);
    expect(goalChoices(365)).toEqual([500, 750, 1000, 1250]);
  });

  it("never runs out, whatever the streak", () => {
    for (let n = 0; n <= 3000; n++) {
      const c = goalChoices(n);
      expect(c).toHaveLength(GOAL_CHOICES);
      expect(c[0]).toBeGreaterThan(n);
      expect(c.toSorted((a, b) => a - b)).toEqual(c);
      expect(new Set(c).size).toBe(GOAL_CHOICES);
    }
  });

  it("counts today when it isn't done yet", () => {
    expect(goalDay(7, { streak: 0, todayDone: false, today: "2026-12-25" })).toBe("2026-12-31");
    expect(goalDay(14, { streak: 7, todayDone: true, today: "2026-12-25" })).toBe("2027-01-01");
  });

  it("knows when to ask", () => {
    const working = { id: 1, days: 7, reachedOn: null };
    const reached = { ...working, reachedOn: "2026-12-25" };
    expect([undefined, null, working, reached].map((goal) => needsGoal({ goal }))).toEqual([false, true, false, true]);
    expect(currentGoal({ goal: working })).toBe(working);
    expect(currentGoal({ goal: reached })).toBeNull();
  });

  it("has a line for every choice", () => {
    expect(GOAL_PICK_LINES).toHaveLength(GOAL_CHOICES);
  });
});
