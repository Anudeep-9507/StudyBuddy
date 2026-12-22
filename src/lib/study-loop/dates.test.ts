import { describe, expect, it } from "vitest";
import { clockTime, from12Hour, shortTime, to12Hour } from "./dates";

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

describe("times on screen", () => {
  it("writes them on the 12-hour clock", () => {
    expect(["13:37", "00:05:00", "12:00", "09:30:00"].map(shortTime)).toEqual(["1:37 PM", "12:05 AM", "12:00 PM", "9:30 AM"]);
    expect(clockTime(new Date("2026-12-22T08:07:00Z"), "Asia/Kolkata")).toBe("1:37 PM");
  });
});
