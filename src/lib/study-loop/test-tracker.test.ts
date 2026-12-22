import { describe, expect, it } from "vitest";
import { readResult, sortTests, testPercent, testProblem, testWhen, type TestRow } from "./test-tracker";

const row = (id: string, date: string, taken = false): TestRow => ({
  id, name: id, subjectId: null, subject: null, tone: "sky", date, taken, result: null,
});

describe("test tracker", () => {
  it("puts tests still to take first, soonest at the top, then the latest taken", () => {
    const rows = [row("old", "2026-12-01", true), row("far", "2027-01-10"), row("recent", "2026-12-20", true), row("soon", "2026-12-24")];
    expect(sortTests(rows).map((r) => r.id)).toEqual(["soon", "far", "recent", "old"]);
  });

  it("says when a test is", () => {
    const today = "2026-12-31";
    expect(testWhen("2026-12-31", today)).toBe("Today");
    expect(testWhen("2027-01-01", today)).toBe("Tomorrow");
    expect(testWhen("2027-01-05", today)).toBe("In 5 days");
    expect(testWhen("2026-12-30", today)).toBe("Date passed");
  });

  it("checks a test before it is saved", () => {
    const test = { name: "Mock 1", subjectId: null, date: "2026-12-24" };
    expect(testProblem(test)).toBeNull();
    expect(testProblem({ ...test, name: "  " })).toMatch(/Name/);
    expect(testProblem({ ...test, date: "2026-02-30" })).toMatch(/date/);
    expect(testProblem({ ...test, newSubject: "Aptitude" })).toBeNull();
    expect(testProblem({ ...test, newSubject: "x".repeat(81) })).toMatch(/subject/);
  });

  it("reads the marks", () => {
    expect(readResult("", " ")).toEqual({ result: null });
    expect(readResult("72.5", "100")).toEqual({ result: { score: 72.5, max: 100 } });
    expect(readResult("-4", "200")).toEqual({ result: { score: -4, max: 200 } });
    for (const [s, m] of [["72", ""], ["", "100"], ["101", "100"], ["0", "0"], ["x", "100"], ["1", "100000"]])
      expect(readResult(s, m)).toHaveProperty("problem");
    expect(testPercent({ score: 47, max: 60 })).toBe(78);
  });
});
