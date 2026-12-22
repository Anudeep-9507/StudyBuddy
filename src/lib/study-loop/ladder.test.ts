import { describe, expect, it } from "vitest";
import { addDays, daysBetween } from "./dates";
import { redateAfterRevision, roundLabel, scheduleRounds } from "./ladder";

const today = "2026-12-19";
/** The five-round ladder the SQL checks use. */
const FIVE = [1, 3, 7, 14, 30];
const offsets = (rounds: { dueOn: string; completed: boolean }[]) =>
  rounds.filter((r) => !r.completed).map((r) => daysBetween(today, r.dueOn));

describe("ladder", () => {
  it("schedules the default 1, 3, 7, 21 days out", () => {
    const rounds = scheduleRounds(today);
    expect(rounds.map((r) => r.round)).toEqual([1, 2, 3, 4]);
    expect(offsets(rounds)).toEqual([1, 3, 7, 21]);
  });

  it("honours a custom ladder", () => {
    expect(offsets(scheduleRounds(today, [2, 5]))).toEqual([2, 5]);
  });

  it("re-dates later rounds from a late Got it, keeping gaps (matches the SQL checks)", () => {
    const late = scheduleRounds(addDays(today, -4), FIVE);
    expect(offsets(redateAfterRevision(late, 1, "got_it", today))).toEqual([2, 6, 13, 29]);
  });

  it("pulls the next round to tomorrow on Shaky and shifts the rest", () => {
    const late = redateAfterRevision(scheduleRounds(addDays(today, -4), FIVE), 1, "got_it", today);
    expect(offsets(redateAfterRevision(late, 2, "shaky", today))).toEqual([1, 8, 24]);
  });

  it("is a no-op for an already completed round", () => {
    const once = redateAfterRevision(scheduleRounds(today), 1, "got_it", addDays(today, 1));
    expect(redateAfterRevision(once, 1, "shaky", addDays(today, 1))).toEqual(once);
  });

  it("labels rounds", () => {
    expect(roundLabel(2, 5)).toBe("Revision 2 of 5");
  });
});
