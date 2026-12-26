import { describe, expect, it } from "vitest";
import { aimWords } from "@/lib/aim-words";
import { analysisHref, bestPart, buildBars, byPart, bySubject, chartLines, comparison, formatMinutes, dayFrom, nextSteps, periodAfter, periodBefore, periodOf, periodTitle, secondsByHour, type FocusSession } from "./analysis";

const TZ = "Asia/Kolkata";
const TODAY = "2026-12-26"; // a Saturday
/** A session on `day` from `time` in Kolkata. */
const focus = (day: string, time: string, minutes: number, about: string | null = "Physics"): FocusSession => ({
  day,
  startedAt: Date.parse(`${day}T${time}:00+05:30`),
  focusSeconds: minutes * 60,
  about,
});

describe("periods", () => {
  it("finds the day, Monday-first week, month and year", () => {
    expect(periodOf("day", TODAY)).toEqual({ from: TODAY, to: TODAY });
    expect(periodOf("week", TODAY)).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(periodOf("week", "2026-12-27")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(periodOf("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(periodOf("year", TODAY)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("steps over month and year ends", () => {
    expect(periodBefore("month", periodOf("month", "2027-01-31"))).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodAfter("week", periodOf("week", "2026-12-30"))).toEqual({ from: "2027-01-04", to: "2027-01-10" });
  });
  it("names them", () => {
    const title = (v: "day" | "week" | "month" | "year", d: string) => periodTitle(v, periodOf(v, d), TODAY);
    expect([title("day", TODAY), title("day", "2026-12-25"), title("day", "2026-12-20")]).toEqual(["Today", "Yesterday", "Sun 20 Dec"]);
    expect([title("week", TODAY), title("week", "2026-12-14"), title("week", "2025-12-09")]).toEqual(["This week", "Last week", "8 Dec to 14 Dec 2025"]);
    expect([title("month", TODAY), title("year", TODAY)]).toEqual(["December 2026", "2026"]);
  });
  it("takes only real days that have come from the address", () => {
    expect(["2026-12-01", "2026-02-30", "2027-01-01", "x", undefined].map((d) => dayFrom(d, TODAY))).toEqual(["2026-12-01", TODAY, TODAY, TODAY, TODAY]);
    expect(analysisHref("month", "2026-12-02", TODAY)).toBe("/analysis?view=month");
    expect(analysisHref("day", "2026-12-02", TODAY)).toBe("/analysis?view=day&day=2026-12-02");
  });
});

describe("focus by hour", () => {
  it("splits a session over the hours it ran through, in a half-hour time zone", () => {
    const h = secondsByHour([focus(TODAY, "09:40", 50)], TZ);
    expect([h[9], h[10]].map((s) => Math.round(s / 60))).toEqual([20, 30]);
  });
  it("leaves pauses out when it knows them, and keeps the logged total", () => {
    const at = (t: string) => Date.parse(`${TODAY}T${t}:00+05:30`);
    const h = secondsByHour([{ ...focus(TODAY, "09:00", 40), spans: [{ from: at("09:00"), to: at("09:20") }, { from: at("11:00"), to: at("11:20") }] }], TZ);
    expect([h[9], h[10], h[11]].map((s) => Math.round(s / 60))).toEqual([20, 0, 20]);
  });
  it("keeps focus past midnight in the day it started on", () => {
    const h = secondsByHour([focus(TODAY, "23:30", 60)], TZ);
    expect(Math.round(h[23] / 60)).toBe(60);
    expect(h[0]).toBe(0);
  });
});

describe("bars", () => {
  const bars = (view: "day" | "week" | "month" | "year", sessions: FocusSession[]) =>
    buildBars({ view, period: periodOf(view, TODAY), today: TODAY, timeZone: TZ, sessions, goalOf: () => 60 });
  it("shows the waking day, longer when there was focus outside it", () => {
    expect(bars("day", [focus(TODAY, "10:00", 30)]).map((b) => b.key).filter((_, i, a) => i === 0 || i === a.length - 1)).toEqual(["6", "22"]);
    expect(bars("day", [focus(TODAY, "03:00", 30)])[0].key).toBe("3");
  });
  it("marks days that reached their goal and days to come", () => {
    const week = bars("week", [focus("2026-12-21", "10:00", 45), focus("2026-12-21", "15:00", 15), focus(TODAY, "10:00", 59)]);
    expect(week.map((b) => [b.label, b.minutes, b.met, b.ahead])).toEqual([
      ["Mon", 60, true, false],
      ["Tue", 0, false, false],
      ["Wed", 0, false, false],
      ["Thu", 0, false, false],
      ["Fri", 0, false, false],
      ["Sat", 59, false, false],
      ["Sun", 0, false, true],
    ]);
  });
  it("adds up months, and has a bar for every day of a month", () => {
    const year = bars("year", [focus("2026-03-02", "10:00", 45), focus("2026-03-30", "10:00", 45)]);
    expect([year.length, year[2].label, year[2].minutes]).toEqual([12, "Mar", 90]);
    expect(bars("month", [])).toHaveLength(31);
  });
  it("picks round lines that hold the tallest bar", () => {
    expect([1, 50, 95, 400, 5000].map((m) => chartLines(m))).toEqual([[5], [20, 40, 60], [60, 120], [180, 360, 540], [1800, 3600, 5400]]);
  });
});

describe("what it says", () => {
  it("folds small subjects into one line", () => {
    const all = ["A", "B", "C", "D", "E", "F"].map((n, i) => focus(TODAY, "10:00", 60 - i, n));
    expect(bySubject(all)).toEqual([{ name: "A", minutes: 60 }, { name: "B", minutes: 59 }, { name: "C", minutes: 58 }, { name: "D", minutes: 57 }, { name: "2 more", minutes: 111 }]);
    expect(bySubject(all.slice(0, 5))).toHaveLength(5);
    expect(bySubject([focus(TODAY, "10:00", 5, null)])[0].name).toBe("Other focus");
  });
  it("names a best time only when it is clear", () => {
    const parts = (...s: FocusSession[]) => byPart(secondsByHour(s, TZ));
    expect(bestPart(parts(focus(TODAY, "18:00", 90), focus(TODAY, "08:00", 30)))?.id).toBe("evening");
    expect(bestPart(parts(focus(TODAY, "01:00", 90)))?.id).toBe("night");
    expect(bestPart(parts(focus(TODAY, "18:00", 60), focus(TODAY, "08:00", 58)))).toBeNull();
    expect(bestPart(parts(focus(TODAY, "18:00", 20)))).toBeNull();
  });
  it("says a gain as a gain, and never a loss", () => {
    const a = { view: "week" as const, current: true, before: { whole: 600, same: 200 } };
    expect(comparison({ ...a, totalMinutes: 280 })).toEqual({ up: true, text: "1h 20m more than the same days last week" });
    expect(comparison({ ...a, totalMinutes: 120 })).toEqual({ up: false, text: "Last week: 10h" });
    expect(comparison({ ...a, current: false, before: { whole: 90, same: 90 }, totalMinutes: 60 })).toEqual({ up: false, text: "The week before: 1h 30m" });
    expect(comparison({ ...a, before: null, totalMinutes: 60 })).toBeNull();
  });
  it("drops the minutes of very long times", () => {
    expect([125, 5999, 6005].map(formatMinutes)).toEqual(["2h 05m", "99h 59m", "100h"]);
  });
  it("suggests what is due, the subject left the longest and the pace to the exam", () => {
    const input = { today: TODAY, words: aimWords("exam"), revisions: [{ topic: "Vectors" }, { topic: "Waves" }], aim: { name: "GATE", date: "2027-01-23" }, topicsLeft: 9 };
    const subjects = [
      { name: "Maths", since: "2026-11-01", lastFocus: "2026-12-24" },
      { name: "Physics", since: "2026-11-01", lastFocus: "2026-12-14" },
      { name: "Chemistry", since: "2026-12-24", lastFocus: null },
    ];
    expect(nextSteps({ ...input, subjects }).map((s) => [s.title, s.detail])).toEqual([
      ["2 revisions due", "Start with Vectors"],
      ["Make time for Physics", "Last focus 12 days ago"],
      ["GATE is in 28 days", "9 topics left, about 3 a week"],
    ]);
    expect(nextSteps({ ...input, revisions: [], subjects: [], aim: { name: "GATE", date: "2026-12-27" }, topicsLeft: 1 }).map((s) => [s.title, s.detail])).toEqual([["GATE is tomorrow", "1 topic left"]]);
    expect(nextSteps({ ...input, revisions: [], subjects: [], aim: { name: "GATE", date: "2026-12-01" } })).toEqual([]);
  });
});
