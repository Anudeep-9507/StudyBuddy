import { describe, expect, it } from "vitest";
import { storedSegments, timerFromRow } from "./session";
import {
  breakNote,
  breakView,
  changeTimer,
  computeTimer,
  customPlan,
  isEarlyFinish,
  pauseTimer,
  pomodoroPlan,
  ranFullTime,
  restartLoss,
  resumeTimer,
  slotTimer,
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

  it("runs a slot for exactly its own length", () => {
    expect(slotTimer({ kind: "session", durationMinutes: 35 })).toEqual([{ kind: "focus", minutes: 35 }]);
    expect(slotTimer({ kind: "break", durationMinutes: 10 })).toEqual([{ kind: "break", minutes: 10 }]);
    // Saved before a length was required.
    expect(slotTimer({ kind: "session", durationMinutes: null })).toEqual([{ kind: "focus", minutes: 50 }]);
    expect(techniqueLabel("custom", slotTimer({ kind: "break", durationMinutes: 10 }))).toBe("Break 10 min");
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

  it("counts a slot's full time only once all of its focus has run", () => {
    const plan = customPlan(50);
    expect(ranFullTime(plan, 49 * 60)).toBe(false);
    expect(ranFullTime(plan, 50 * 60 - 1)).toBe(true);
    expect(ranFullTime(plan, 50 * 60)).toBe(true);
    // The break after the last focus isn't needed.
    expect(ranFullTime(pomodoroPlan(), 50 * 60)).toBe(true);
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
    expect(breakNote(s, computeTimer(s, now), now, "Asia/Kolkata")).toBe("5 min break at 5:55 PM");
  });
});

describe("breaks and restart", () => {
  it("stops the focus clock for a break and picks it up where it was", () => {
    let s = changeTimer(pomo(), "break", t0 + 10 * min);
    expect(breakView(s, t0 + 12 * min)).toMatchObject({ remaining: 3 * 60, over: false });
    expect(breakView(s, t0 + 40 * min)).toMatchObject({ remaining: 0, over: true });
    s = changeTimer(s, "resume", t0 + 40 * min);
    expect(breakView(s, t0 + 40 * min)).toBeNull();
    expect(computeTimer(s, t0 + 41 * min).remaining).toBe(14 * 60);
  });

  it("extends a break, counting from now once it is over", () => {
    const s = changeTimer(pomo(), "break", t0);
    expect(breakView(changeTimer(s, "extend", t0 + 2 * min), t0 + 2 * min)?.remaining).toBe(8 * 60);
    expect(breakView(changeTimer(s, "extend", t0 + 20 * min), t0 + 20 * min)?.remaining).toBe(5 * 60);
    expect(breakView(changeTimer(s, "extend-long", t0 + 2 * min), t0 + 2 * min)?.remaining).toBe(13 * 60);
    // A planned break stretches too.
    const planned = changeTimer(pomo(), "extend-long", t0 + 26 * min);
    expect(computeTimer(planned, t0 + 26 * min)).toMatchObject({ mode: "break", remaining: 14 * 60 });
  });

  it("sets a break to a length counted from now", () => {
    const at = t0 + 13 * min;
    const s = changeTimer(changeTimer(pomo(), "break", t0 + 10 * min), { breakMinutes: 20 }, at);
    expect(breakView(s, at)).toMatchObject({ remaining: 20 * 60, progress: 0, over: false });
    // The focus clock hasn't moved.
    expect(computeTimer(s, at).remaining).toBe(15 * 60);
    // Once over, it starts afresh too.
    expect(breakView(changeTimer(s, { breakMinutes: 3 }, at + 60 * min), at + 60 * min)?.remaining).toBe(3 * 60);
    // A planned break.
    const planned = computeTimer(changeTimer(pomo(), { breakMinutes: 12 }, t0 + 27 * min), t0 + 27 * min);
    expect(planned).toMatchObject({ mode: "break", remaining: 12 * 60, focusSeconds: 25 * 60 });
  });

  it("ignores a break length outside a break or out of range", () => {
    expect(changeTimer(pomo(), { breakMinutes: 20 }, t0 + min)).toEqual(pomo());
    const s = changeTimer(pomo(), "break", t0 + min);
    for (const breakMinutes of [0, -5, 2.5, 121, NaN]) expect(changeTimer(s, { breakMinutes }, t0 + 2 * min)).toEqual(s);
  });

  it("ends a planned break early", () => {
    const s = changeTimer(pomo(), "resume", t0 + 27 * min);
    const v = computeTimer(s, t0 + 28 * min);
    expect(v.mode).toBe("focus");
    expect(v.remaining).toBe(24 * 60);
    expect(v.focusSeconds).toBe(26 * 60);
    // The last break has no focus after it.
    expect(changeTimer(pomo(), "resume", t0 + 57 * min)).toEqual(pomo());
  });

  it("restarts the clock on show and keeps finished slots", () => {
    const at = t0 + 40 * min;
    expect(restartLoss(pomo(), computeTimer(pomo(), at))).toBe(10 * 60);
    const v = computeTimer(changeTimer(pomo(), "restart", at), at);
    expect(v.segmentIndex).toBe(2);
    expect(v.remaining).toBe(25 * 60);
    expect(v.focusSeconds).toBe(25 * 60);

    const onBreak = changeTimer(pomo(), "break", t0 + 10 * min);
    const again = changeTimer(onBreak, "restart", t0 + 13 * min);
    expect(breakView(again, t0 + 13 * min)?.remaining).toBe(5 * 60);
    expect(computeTimer(again, t0 + 13 * min).remaining).toBe(15 * 60);
  });

  it("drops the time before a restart from what is logged", () => {
    const slot: TimerSession = { technique: "custom", segments: slotTimer({ kind: "session", durationMinutes: 50 }), startedAt: t0, pausedMs: 0, pausedAt: null };
    // 20 minutes, a 5 minute break, 10 more, then a restart.
    let s = changeTimer(slot, "break", t0 + 20 * min);
    s = changeTimer(s, "resume", t0 + 25 * min);
    expect(restartLoss(s, computeTimer(s, t0 + 35 * min))).toBe(30 * 60);
    s = changeTimer(s, "restart", t0 + 35 * min);
    expect(computeTimer(s, t0 + 35 * min)).toMatchObject({ focusSeconds: 0, remaining: 50 * 60 });
    expect(computeTimer(s, t0 + 47 * min).focusSeconds).toBe(12 * 60);
  });

  it("keeps the break length when stored", () => {
    const s = changeTimer(changeTimer(pomo(), "break", t0 + min), "extend", t0 + 2 * min);
    const row = {
      id: "s",
      technique: s.technique,
      segments: storedSegments(s),
      started_at: new Date(s.startedAt).toISOString(),
      paused_ms: s.pausedMs,
      paused_at: new Date(s.pausedAt!).toISOString(),
      ended_at: null,
    };
    expect(timerFromRow(row)).toEqual(s);
  });
});
