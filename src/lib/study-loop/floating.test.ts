import { describe, expect, it } from "vitest";
import { endWarning, floatView, loggedMinutes, tabTitle } from "./floating";
import type { SharedFocus } from "./focus-store";
import type { TimerSession } from "./timer";

const T0 = Date.UTC(2026, 11, 28, 9);
const min = (m: number) => T0 + m * 60_000;
const focus = (timer: Partial<TimerSession> = {}, more: Partial<SharedFocus> = {}): SharedFocus => ({
  id: "s1",
  topic: "Vectors",
  timer: { technique: "custom", segments: [{ kind: "focus", minutes: 50 }], startedAt: T0, pausedMs: 0, pausedAt: null, ...timer },
  ...more,
});

describe("floatView", () => {
  it("counts a focus slot down and fills its bar", () => {
    const v = floatView(focus(), min(20));
    expect(v).toMatchObject({ phase: "focus", label: "Focus mode", seconds: 30 * 60, early: true, breakSlot: false });
    expect(v.share).toBeCloseTo(0.4);
  });

  it("drains a taken break, then waits", () => {
    const f = focus({ pausedAt: min(20), breakMinutes: 5 });
    expect(floatView(f, min(21))).toMatchObject({ phase: "break", seconds: 4 * 60, resume: true });
    expect(floatView(f, min(21)).share).toBeCloseTo(0.8);
    expect(floatView(f, min(26))).toMatchObject({ phase: "over", seconds: 0, resume: true });
  });

  it("has nothing to resume in a break slot, or in the plan's last break", () => {
    expect(floatView(focus({ segments: [{ kind: "break", minutes: 10 }] }), min(1))).toMatchObject({ phase: "break", breakSlot: true, resume: false });
    const plan = focus({ segments: [{ kind: "focus", minutes: 25 }, { kind: "break", minutes: 5 }] });
    expect(floatView(plan, min(26))).toMatchObject({ phase: "break", breakSlot: false, resume: false });
  });

  it("says when the plan has run out", () => {
    expect(floatView(focus(), min(51))).toMatchObject({ phase: "done", label: "Time\u2019s up", share: 1 });
  });

  it("counts a stopwatch up, without a bar", () => {
    expect(floatView(focus({ technique: "stopwatch", segments: [] }), min(3))).toMatchObject({ seconds: 180, share: null, early: false });
  });
});

describe("loggedMinutes", () => {
  it("floors a session cut short and counts a full one whole", () => {
    expect(loggedMinutes(focus(), min(12.9))).toBe(12);
    expect(loggedMinutes(focus(), min(50) - 2000)).toBe(50);
    expect(loggedMinutes(focus(), min(70))).toBe(50);
  });
});

describe("endWarning", () => {
  const says = (f: SharedFocus, at: number) => endWarning(f, floatView(f, at));
  it("tells what is kept and what isn't", () => {
    expect(says(focus(), min(23))).toBe("23 min will be logged.");
    expect(says(focus(), min(0.5))).toBe("Under a minute. The slot stays on your schedule.");
    expect(says(focus({}, { mandatory: true }), min(23))).toContain("won\u2019t count as done");
  });
});

describe("tabTitle", () => {
  it("shows the time and what it is for", () => {
    expect(tabTitle(focus(), min(20))).toBe("30:00 \u00b7 Vectors");
    expect(tabTitle(focus({ pausedAt: min(20), breakMinutes: 5 }), min(21))).toBe("04:00 \u00b7 Break");
    expect(tabTitle(focus({ pausedAt: min(20), breakMinutes: 5 }), min(26))).toBe("Break\u2019s over \u00b7 StudyBuddy");
  });
});
