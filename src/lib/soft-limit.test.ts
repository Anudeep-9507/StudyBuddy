import { describe, expect, it } from "vitest";
import { softLimit } from "./soft-limit";

describe("softLimit", () => {
  it("leaves normal levels as they are", () => {
    for (const v of [0, 0.2, -0.45, 0.7]) expect(softLimit(v)).toBe(v);
  });
  it("keeps louder ones under the top, still rising, the same both ways", () => {
    const out = [0.71, 0.9, 1.1, 1.4].map(softLimit);
    for (let i = 1; i < out.length; i++) expect(out[i]).toBeGreaterThan(out[i - 1]);
    expect(softLimit(4)).toBeLessThanOrEqual(1);
    expect(softLimit(-1.4)).toBe(-softLimit(1.4));
  });
});
