import { describe, expect, it } from "vitest";
import {
  breakNote,
  computeTimer,
  customPlan,
  isEarlyFinish,
  pauseTimer,
  pomodoroPlan,
  resumeTimer,
  techniqueLabel,
  type TimerSession,
} from "./timer";

const t0 = Date.UTC(2026, 11, 19, 12, 0, 0);
const min = 60_000;
const pomo = (): TimerSession => ({ technique: "pomodoro", segments: pomodoroPlan(), startedAt: t0, pausedMs: 0, pausedAt: null });

describe("timer", () => {
  it("labels techniques", () => {
    expect(techniqueLabel("pomodoro", pomodoroPlan())).toBe("Pomodoro 25 / 5");
    expect(techniqueLabel("custom", customPlan(40))).toBe("Focus 40 min");
    expect(techniqueLabel("stopwatch", [])).toBe("Stopwatch");
  });

  it("counts down the first focus segment", () => {
    const v = computeTimer(pomo(), t0 + 7 * min);
    expect(v.mode).toBe("focus");
    expect(v.remaining).toBe(18 * 60);
    expect(v.focusSeconds).toBe(7 * 60);
    expect(v.segments.map((s) => s.state)).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
    expect(v.trackLabel).toBe("Pomodoro 1 of 2, 28% done");
  });

  it("moves into the break and doesn't count it as focus", () => {
    const v = computeTimer(pomo(), t0 + 27 * min);
    expect(v.mode).toBe("break");
    expect(v.remaining).toBe(3 * 60);
    expect(v.focusSeconds).toBe(25 * 60);
    expect(v.segments.map((s) => s.state)).toEqual(["done", "current", "upcoming", "upcoming"]);
  });

  it("finishes when the plan runs out", () => {
    const v = computeTimer(pomo(), t0 + 61 * min);
    expect(v.finished).toBe(true);
    expect(v.remaining).toBe(0);
    expect(v.focusSeconds).toBe(50 * 60);
    expect(isEarlyFinish(pomo(), v)).toBe(false);
    expect(isEarlyFinish(pomo(), computeTimer(pomo(), t0 + min))).toBe(true);
  });

  it("freezes while paused and survives a reload from stored timestamps", () => {
    let s = pauseTimer(pomo(), t0 + 10 * min);
    expect(computeTimer(s, t0 + 40 * min).remaining).toBe(15 * 60);
    expect(computeTimer(s, t0 + 40 * min).status).toBe("paused");
    s = resumeTimer(s, t0 + 40 * min);
    expect(s.pausedMs).toBe(30 * min);
    const reloaded: TimerSession = JSON.parse(JSON.stringify(s));
    expect(computeTimer(reloaded, t0 + 45 * min).remaining).toBe(10 * 60);
  });

  it("runs a stopwatch up", () => {
    const s: TimerSession = { technique: "stopwatch", segments: [], startedAt: t0, pausedMs: 0, pausedAt: null };
    const v = computeTimer(s, t0 + 90 * min);
    expect(v.remaining).toBe(90 * 60);
    expect(v.focusSeconds).toBe(90 * 60);
    expect(isEarlyFinish(s, v)).toBe(false);
  });

  it("says when the next break starts, in the student's time zone", () => {
    const s = pomo();
    const now = t0 + 7 * min;
    expect(breakNote(s, computeTimer(s, now), now, "Asia/Kolkata")).toBe("5 min break at 17:55");
  });
});
