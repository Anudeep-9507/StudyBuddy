import { describe, expect, it } from "vitest";
import { actionMs } from "./Buddy";
import { COPTER_LINES } from "./copter-lines";
import { downwards, fallMs, MISHAPS, nextMishap, sideways } from "./copter-mishaps";

describe("copter mishaps", () => {
  it("never repeats the last one", () => {
    let last: (typeof MISHAPS)[number]["id"] | null = null;
    for (let i = 0; i < 200; i++) {
      const m = nextMishap(400, last);
      expect(m.id).not.toBe(last);
      last = m.id;
    }
  });
  it("only picks what there is room for, even for a tiny drop", () => {
    for (const last of [null, ...MISHAPS.map((m) => m.id)])
      for (const r of [0, 0.5, 0.999]) {
        expect(nextMishap(0, last, () => r).minDrop).toBe(0);
        expect(nextMishap(-12, last, () => r).minDrop).toBe(0);
        expect(nextMishap(100, last, () => r).minDrop).toBeLessThanOrEqual(100);
      }
  });
  it("starts and ends a fall where it should", () => {
    for (const { path } of MISHAPS) {
      expect(downwards(path, 0)).toBe(0);
      expect(downwards(path, 1)).toBe(1);
      expect(sideways(path, 0, 0)).toBeCloseTo(0);
      expect(sideways(path, 1234, 1)).toBeCloseTo(0);
      expect(fallMs(path, 0)).toBeGreaterThan(0);
    }
  });
  it("ends every landing with a test spin, and never gets stuck in a held act", () => {
    for (const m of MISHAPS) {
      expect(m.after.at(-1)?.[0]).toBe("test");
      for (const [act, lines] of m.after) {
        expect(actionMs(act)).toBeLessThan(10000);
        expect(COPTER_LINES[lines].length).toBeGreaterThan(1);
      }
    }
  });
});
