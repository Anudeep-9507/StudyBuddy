import { describe, expect, it } from "vitest";
import { copySource, dateText, dayLabel, onDay, slotsText } from "./plan-days";

const today = "2026-12-26";

describe("day names", () => {
  it("names the days around today and dates the rest", () => {
    expect(["2026-12-25", today, "2026-12-27", "2026-12-28", "2026-12-24"].map((d) => dayLabel(d, today))).toEqual(["Yesterday", "Today", "Tomorrow", "Mon 28", "Thu 24 Dec"]);
  });
  it("adds the year only when it is far away", () => {
    expect(["2027-01-20", "2025-12-24"].map((d) => dayLabel(d, today))).toEqual(["Wed 20 Jan", "Wed 24 Dec 2025"]);
  });
  it("dates today and tomorrow, too", () => {
    expect([today, "2026-12-27", "2026-12-25"].map((d) => dateText(d, today))).toEqual(["Sat 26 Dec", "Sun 27 Dec", "Fri 25 Dec"]);
  });
  it("fits a sentence", () => {
    expect(["2026-12-25", today, "2026-12-20"].map((d) => onDay(d, today))).toEqual(["yesterday", "today", "on Sun 20 Dec"]);
  });
});

describe("slotsText", () => {
  const of = (...kinds: ("session" | "break")[]) => slotsText(kinds.map((kind) => ({ kind })));
  it("counts breaks apart from slots", () => {
    expect([of("session"), of("session", "break", "session"), of("break"), of()]).toEqual(["1 slot", "2 slots and 1 break", "1 break", "0 slots"]);
  });
});

describe("copySource", () => {
  it("takes the last planned day before", () => {
    expect(copySource(["2026-12-28", "2026-12-20", "2026-12-24"], "2026-11-30", today)).toBe("2026-12-24");
  });
  it("looks in earlier months before later days", () => {
    expect(copySource(["2026-12-28"], "2026-11-30", today)).toBe("2026-11-30");
    expect(copySource(["2026-12-30", "2026-12-28"], null, today)).toBe("2026-12-28");
  });
  it("is null with nothing planned anywhere", () => {
    expect(copySource([], null, today)).toBeNull();
  });
});
