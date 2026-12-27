import { describe, expect, it } from "vitest";
import { ago, dateOf, logLine, versus } from "./format";
import type { AdminLogEntry } from "./types";

const TZ = "Asia/Kolkata";
const now = new Date("2026-12-27T10:00:00Z");

describe("ago", () => {
  it("counts days in the admin's time zone, not hours", () => {
    expect(ago("2026-12-27T01:00:00Z", now, TZ)).toBe("Today");
    // 23:30 on the 26th in Kolkata.
    expect(ago("2026-12-26T18:00:00Z", now, TZ)).toBe("Yesterday");
    // Already the 27th there.
    expect(ago("2026-12-26T19:00:00Z", now, TZ)).toBe("Today");
    expect(ago("2026-12-20T10:00:00Z", now, TZ)).toBe("7 days ago");
  });
  it("gives the date after a month, and says never", () => {
    expect(ago("2026-10-01T10:00:00Z", now, TZ)).toBe("1 Oct 2026");
    expect(ago(null, now, TZ)).toBe("Never");
  });
});

it("a plain day stays that day in every time zone", () => {
  expect(dateOf("2026-12-27", "America/Los_Angeles")).toBe("27 Dec 2026");
});

it("compares two weeks in words", () => {
  const n = (x: number) => String(x);
  expect(versus(5, 2, n)).toBe("3 more than the week before");
  expect(versus(2, 5, n)).toBe("3 less than the week before");
  expect(versus(2, 2, n)).toBe("Same as the week before");
});

it("doesn't name an account that is gone", () => {
  const e: AdminLogEntry = { id: 1, at: "", action: "suspended", detail: null, admin: "A", studentId: null, student: null };
  expect(logLine(e)).toBe("Suspended a deleted account");
});
