import { describe, expect, it } from "vitest";
import { EBBINGHAUS, keptAlone, keptWithRevisions, LAST_DAY, REVISION_DAYS } from "./memory";

describe("keptAlone", () => {
  it("starts full and passes through every measurement", () => {
    expect(keptAlone(0)).toBe(1);
    for (const p of EBBINGHAUS) expect(keptAlone(p.day)).toBeCloseTo(p.kept);
  });
});

describe("keptWithRevisions", () => {
  it("is the plain curve until the first revision", () => {
    expect(keptWithRevisions(2, [])).toBe(keptAlone(2));
    expect(keptWithRevisions(2, [3, 7])).toBe(keptAlone(2));
  });

  it("comes back to full on a revision day and keeps more with each one", () => {
    for (const d of REVISION_DAYS) expect(keptWithRevisions(d, REVISION_DAYS)).toBeCloseTo(1);
    const ends = REVISION_DAYS.map((_, i) => keptWithRevisions(29.9, REVISION_DAYS.slice(0, i)));
    expect([...ends].sort((a, b) => a - b)).toEqual(ends);
    expect(keptWithRevisions(LAST_DAY, REVISION_DAYS)).toBeLessThanOrEqual(1);
  });
});
