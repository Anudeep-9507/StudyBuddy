import { describe, expect, it } from "vitest";
import { from12Hour, to12Hour } from "./dates";

describe("12-hour times", () => {
  it("reads midnight, noon and afternoon times", () => {
    expect(to12Hour("00:00:00")).toEqual({ hour: 12, minute: 0, period: "AM" });
    expect(to12Hour("12:30")).toEqual({ hour: 12, minute: 30, period: "PM" });
    expect(to12Hour("14:07:00")).toEqual({ hour: 2, minute: 7, period: "PM" });
    expect(to12Hour("")).toBeNull();
    expect(to12Hour(null)).toBeNull();
  });

  it("turns every minute of the day back into itself", () => {
    for (let m = 0; m < 24 * 60; m += 1) {
      const t = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      expect(from12Hour(to12Hour(t)!)).toBe(t);
    }
  });
});
