import { describe, expect, it } from "vitest";
import { TIMER_SOUNDS } from "./timer-sounds";

const lasts = (s: keyof typeof TIMER_SOUNDS) => Math.max(...TIMER_SOUNDS[s].notes.map((n) => n.at + n.length));

describe("timer sounds", () => {
  it("stay short and quiet, so they never sound like the alarm", () => {
    for (const { notes } of Object.values(TIMER_SOUNDS)) {
      for (const n of notes) expect(n.level).toBeLessThanOrEqual(0.3);
    }
    for (const s of ["start", "break", "resume", "restart", "adjust", "stop", "added", "tick"] as const) expect(lasts(s)).toBeLessThan(1.5);
  });
  it("gives a finished slot the longest and fullest one", () => {
    expect(lasts("complete")).toBeGreaterThan(2);
    expect(TIMER_SOUNDS.complete.notes.length).toBeGreaterThan(4);
  });
});
