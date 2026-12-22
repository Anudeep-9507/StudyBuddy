import { describe, expect, it } from "vitest";
import { nextIntervalDay, presetFor, scheduleError, SCHEDULE_PRESETS } from "./revision-schedule";

describe("revision schedules", () => {
  it("offers Balanced (recommended) and Intensive", () => {
    expect(SCHEDULE_PRESETS.map((p) => [p.id, p.days])).toEqual([
      ["balanced", [1, 3, 7, 14, 30]],
      ["intensive", [1, 2, 4, 7, 14]],
    ]);
    expect(SCHEDULE_PRESETS.find((p) => p.recommended)?.id).toBe("balanced");
  });

  it("accepts increasing whole days from 1 to 365", () => {
    expect(scheduleError([1, 3, 7])).toBeNull();
    expect(scheduleError([5])).toBeNull();
  });

  it("rejects empty, out of range, unordered and blank days", () => {
    expect(scheduleError([])).toMatch(/at least one/);
    expect(scheduleError([0, 2])).toMatch(/Day 1/);
    expect(scheduleError([1, 400])).toMatch(/Day 365/);
    expect(scheduleError([3, 3])).toMatch(/after the one before/);
    expect(scheduleError([1, null])).toMatch(/Day 1/);
    expect(scheduleError(Array.from({ length: 11 }, (_, i) => i + 1))).toMatch(/10/);
  });

  it("suggests the next interval a week after the last", () => {
    expect(nextIntervalDay([])).toBe(1);
    expect(nextIntervalDay([1, 3])).toBe(10);
    expect(nextIntervalDay([360])).toBe(365);
  });

  it("recognises presets", () => {
    expect(presetFor([1, 2, 4, 7, 14])).toBe("intensive");
    expect(presetFor([1, 5])).toBeNull();
    expect(presetFor(null)).toBeNull();
  });
});
