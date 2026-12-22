import { describe, expect, it } from "vitest";
import { focusState } from "./focus-store";
import { pomodoroPlan } from "./timer";

const t0 = 1_800_000_000_000;
const focus = (over: object = {}) => ({
  id: "s1",
  topic: "Optics",
  timer: { technique: "pomodoro" as const, segments: pomodoroPlan(25, 5, 2), startedAt: t0, pausedMs: 0, pausedAt: null, ...over },
});
const min = 60_000;

describe("focusState", () => {
  it("reads a running focus block with minutes left", () => {
    expect(focusState(focus(), t0 + 10 * min)).toEqual({ phase: "focus", minutesLeft: 15, segment: 0 });
  });
  it("sees a planned break", () => {
    expect(focusState(focus(), t0 + 27 * min)).toMatchObject({ phase: "break", minutesLeft: 3, segment: 1 });
  });
  it("sees a taken break and when it runs out", () => {
    const f = focus({ pausedAt: t0 + 5 * min, breakMinutes: 5 });
    expect(focusState(f, t0 + 7 * min)).toMatchObject({ phase: "break", minutesLeft: 3 });
    expect(focusState(f, t0 + 11 * min)).toMatchObject({ phase: "break-over" });
  });
  it("knows when the whole plan is over", () => {
    expect(focusState(focus(), t0 + 61 * min).phase).toBe("done");
  });
});
