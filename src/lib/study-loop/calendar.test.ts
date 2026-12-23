import { describe, expect, it } from "vitest";
import { dayTitle, entryTone, ladderLabel, monthCells, monthTitle, repLabel, sharedLadder, shiftMonth } from "./calendar";

describe("calendar", () => {
  it("lays out December 2026 from Monday", () => {
    const cells = monthCells("2026-12");
    expect(cells.length).toBe(35);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe("2026-12-01");
    expect(cells[31]).toBe("2026-12-31");
    expect(cells[32]).toBeNull();
  });

  it("moves across years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthTitle("2027-01")).toBe("January 2027");
  });

  it("names a schedule only when every subject keeps it", () => {
    expect(sharedLadder([{ ladder: [1, 3, 7] }, { ladder: [1, 3, 7] }])).toEqual([1, 3, 7]);
    expect(sharedLadder([{ ladder: [1, 3, 7] }, { ladder: [1, 2] }])).toBeNull();
    expect(sharedLadder([])).toBeNull();
  });

  it("labels days, reps and tones", () => {
    expect(dayTitle("2026-12-20")).toBe("Sunday, Dec 20");
    expect(repLabel(2, [1, 3, 7, 14, 30])).toBe("Rep 2 \u00b7 Day 3");
    expect(repLabel(6, [1, 3])).toBe("Rep 6");
    expect(ladderLabel([1, 3, 7, 21])).toBe("Day 1, 3, 7, 21");
    expect(entryTone({ done: false, date: "2026-12-19" }, "2026-12-20")).toBe("overdue");
    expect(entryTone({ done: false, date: "2026-12-20" }, "2026-12-20")).toBe("due");
    expect(entryTone({ done: false, date: "2026-12-21" }, "2026-12-20")).toBe("upcoming");
    expect(entryTone({ done: true, date: "2026-12-21" }, "2026-12-20")).toBe("done");
  });
});
