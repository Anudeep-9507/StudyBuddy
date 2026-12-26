import { describe, expect, it } from "vitest";
import { dayOf, examCountdown, examDay, examProblem, inWeeks, suggestExam } from "./exam";

const exam = { kind: "exam" as const, name: "Prelims", date: "2027-01-22", startsOn: "2026-12-01" };

describe("examCountdown", () => {
  it("counts whole days and how far along today is", () => {
    const c = examCountdown(exam, "2026-12-21");
    expect(c).toMatchObject({ phase: "ahead", daysLeft: 32, count: 32, headline: "days left" });
    expect(c.share).toBeCloseTo(20 / 52);
  });
  it("turns close in the last week, then today, then past", () => {
    expect(examCountdown(exam, "2027-01-14").phase).toBe("ahead");
    expect(examCountdown(exam, "2027-01-15").phase).toBe("close");
    expect(examCountdown(exam, "2027-01-21").headline).toBe("day left");
    expect(examCountdown(exam, "2027-01-22")).toMatchObject({ phase: "today", share: 1, count: null });
    expect(examCountdown(exam, "2027-01-23")).toMatchObject({ phase: "past", share: 1, headline: "1 day ago" });
  });
  it("starts empty on the first day", () => {
    expect(examCountdown({ ...exam, startsOn: "2026-12-21" }, "2026-12-21").share).toBe(0);
  });
});

it("says long waits in weeks", () => {
  expect(inWeeks(32)).toBe("4 weeks 4 days");
  expect(inWeeks(15)).toBe("2 weeks 1 day");
  expect(inWeeks(21)).toBe("3 weeks");
  expect(inWeeks(13)).toBeNull();
});

it("adds the year only when it differs", () => {
  expect(examDay("2026-12-01", "2026-12-21")).toBe("1 Dec");
  expect(examDay("2027-01-22", "2026-12-21")).toBe("22 Jan 2027");
});

it("checks what was typed", () => {
  const today = "2026-12-21";
  expect(examProblem(exam, today)).toBeNull();
  expect(examProblem({ ...exam, date: today, startsOn: today }, today)).toBeNull();
  expect(examProblem({ ...exam, name: " " }, today)).toMatch(/Name/);
  expect(examProblem({ ...exam, date: "2026-12-20" }, today)).toMatch(/passed/);
  expect(examProblem({ ...exam, date: "2027-02-31" }, today)).toMatch(/Pick the exam date/);
  expect(examProblem({ ...exam, startsOn: "2026-12-22" }, today)).toMatch(/after today/);
  expect(examProblem({ ...exam, date: null }, today)).toMatch(/Pick the exam date/);
});

it("lets goals other than exams go without a date", () => {
  const today = "2026-12-21";
  const habit = { kind: "habit" as const, name: "Read every evening", date: null, startsOn: today };
  expect(examProblem(habit, today)).toBeNull();
  expect(examProblem({ ...habit, date: "" }, today)).toBeNull();
  expect(examProblem({ ...habit, name: "" }, today)).toBe("Name your habit.");
  expect(examProblem({ ...habit, date: "2026-12-20" }, today)).toMatch(/passed/);
  expect(examProblem({ ...habit, kind: "hobby" as never }, today)).toMatch(/working towards/);
});

it("counts the day a goal started as day 1", () => {
  expect(dayOf("2026-12-21", "2026-12-21")).toBe(1);
  expect(dayOf("2026-12-01", "2026-12-21")).toBe(21);
  expect(dayOf("2026-12-22", "2026-12-21")).toBe(1);
});

it("suggests the exam most subjects name", () => {
  const today = "2026-12-21";
  expect(suggestExam([], today)).toEqual({ name: "", date: null });
  expect(
    suggestExam(
      [
        { label: "GATE", date: null },
        { label: "UPSC", date: "2026-01-01" },
        { label: "UPSC", date: "2027-05-23" },
      ],
      today,
    ),
  ).toEqual({ name: "UPSC", date: "2027-05-23" });
});
