import { describe, expect, it } from "vitest";
import { buildGoalDays, dayLine, dayName, dayStarted, dueDay, goalMet, markDay, NO_DAY_NOTED, noteDay, overFrom, photoDate, wentOver, type GoalDays, type SessionRow, type SlotRow } from "./goal-day";

const TODAY = "2026-12-25";
const YESTERDAY = "2026-12-24";
const focus = (day: string, minutes: number, about = "Physics", ended = true): SessionRow => ({ day, focusSeconds: minutes * 60, ended, about });
let n = 0;
const slot = (day: string, title: string, status = "planned", more: Partial<SlotRow> = {}): SlotRow => ({
  id: `s${++n}`, day, kind: "session", title, startTime: "09:00:00", minutes: 50, status, position: 1, subjectId: title, topicId: null, ...more,
});
const days = (sessions: SessionRow[], slots: SlotRow[] = [], goal = 60): GoalDays =>
  buildGoalDays({ timeZone: "UTC", today: TODAY, goalOf: () => goal, sessions, slots, revisionsDue: 0 });

describe("what a day came to", () => {
  it("adds up focus by subject, the most first, and leaves breaks out", () => {
    const d = days([focus(TODAY, 20, "Maths"), focus(TODAY, 25), focus(TODAY, 30), { ...focus(TODAY, 0, "Break"), isBreak: true, ended: false }]).today;
    expect(d.doneMinutes).toBe(75);
    expect(d.subjects).toEqual([{ name: "Physics", minutes: 55 }, { name: "Maths", minutes: 20 }]);
    expect(d.running).toBe(false);
  });

  it("counts study slots only, and lists the open ones in the day's order", () => {
    const d = days([], [slot(TODAY, "B", "planned", { startTime: "11:00:00" }), slot(TODAY, "A"), slot(TODAY, "C", "done"), slot(TODAY, "D", "skipped"), slot(TODAY, "Rest", "planned", { kind: "break" })]).today;
    expect([d.slots, d.slotsDone]).toEqual([3, 1]);
    expect(d.left.map((s) => s.title)).toEqual(["A", "B"]);
  });

  it("leaves out what is planned again today", () => {
    const d = days([], [slot(YESTERDAY, "Daily"), slot(YESTERDAY, "Once"), slot(TODAY, "Daily", "done", { startTime: "14:00:00" })]);
    expect(d.last?.left.map((s) => s.title)).toEqual(["Once"]);
  });

  it("looks back on yesterday, or else on the last day with focus", () => {
    expect(days([]).last).toBeNull();
    expect(days([focus("2026-12-22", 10)]).last?.day).toBe("2026-12-22");
    expect(days([focus("2026-12-22", 10)], [slot(YESTERDAY, "A")]).last?.day).toBe(YESTERDAY);
    expect(days([focus("2026-12-10", 10)]).last).toBeNull();
  });

  it("has begun once focus is logged or running", () => {
    expect(dayStarted(days([]).today)).toBe(false);
    expect(dayStarted(days([focus(TODAY, 0.5)]).today)).toBe(false);
    expect(dayStarted(days([focus(TODAY, 1)]).today)).toBe(true);
    expect(dayStarted(days([focus(TODAY, 0, "Physics", false)]).today)).toBe(true);
  });
});

describe("when the snapshot is due", () => {
  it("celebrates today once, when the goal is reached", () => {
    let noted = noteDay(days([focus(TODAY, 30)]), NO_DAY_NOTED);
    const done = days([focus(TODAY, 60)]);
    noted = noteDay(done, noted);
    expect(dueDay(done, noted)?.day).toBe(TODAY);
    noted = markDay(days([focus(TODAY, 60)]).today, noted);
    expect(dueDay(done, noted)).toBeNull();
    // Not again the next morning.
    const next = buildGoalDays({ timeZone: "UTC", today: "2026-12-26", goalOf: () => 60, sessions: [focus(TODAY, 60)], slots: [], revisionsDue: 0 });
    expect(dueDay(next, noteDay(next, noted))).toBeNull();
  });

  it("says nothing about a goal reached on another device", () => {
    const done = days([focus(TODAY, 60)]);
    expect(dueDay(done, noteDay(done, NO_DAY_NOTED))).toBeNull();
    const after = days([focus(YESTERDAY, 60)]);
    expect(dueDay(after, noteDay(after, NO_DAY_NOTED))).toBeNull();
  });

  it("still owes a goal reached just before the app was closed", () => {
    const d = days([focus(YESTERDAY, 60)]);
    expect(goalMet(d.last!)).toBe(true);
    const noted = noteDay(d, { ...NO_DAY_NOTED, open: YESTERDAY });
    // Reading again before it is shown keeps it.
    expect(dueDay(d, noteDay(d, noted))?.day).toBe(YESTERDAY);
    expect(dueDay(d, markDay(d.last!, noted))).toBeNull();
  });

  it("comes back once more when the day goes well past its goal", () => {
    let noted = noteDay(days([focus(TODAY, 20)]), NO_DAY_NOTED);
    noted = markDay(days([focus(TODAY, 60)]).today, noted);
    expect(dueDay(days([focus(TODAY, 74)]), noted)).toBeNull();
    const over = days([focus(TODAY, 75)]);
    expect(dueDay(over, noted)?.doneMinutes).toBe(75);
    // Closed before it could be shown: the next day, then.
    expect(dueDay(days([focus(YESTERDAY, 75)]), { ...noted, open: YESTERDAY, shown: YESTERDAY })?.day).toBe(YESTERDAY);
    noted = markDay(over.today, noted);
    expect(dueDay(days([focus(TODAY, 120)]), noted)).toBeNull();
  });

  it("is shown once when the goal is passed by a lot in one go", () => {
    const noted = noteDay(days([focus(TODAY, 20)]), NO_DAY_NOTED);
    const d = days([focus(TODAY, 90)]);
    expect(dueDay(d, noted)?.day).toBe(TODAY);
    expect(dueDay(d, markDay(d.today, noted))).toBeNull();
  });

  it("looks back on an unfinished day once, before the new one begins", () => {
    const d = days([focus(YESTERDAY, 20)]);
    const noted = noteDay(d, NO_DAY_NOTED);
    expect(dueDay(d, noted)?.day).toBe(YESTERDAY);
    expect(dueDay(d, markDay(d.last!, noted))).toBeNull();
    expect(dueDay(days([focus(YESTERDAY, 20), focus(TODAY, 5)]), noted)).toBeNull();
  });

  it("waits for a session that ran past midnight", () => {
    const d = days([focus(YESTERDAY, 20), focus(YESTERDAY, 0, "Physics", false)]);
    expect(dueDay(d, NO_DAY_NOTED)).toBeNull();
  });
});

it("names days", () => {
  expect([dayName(TODAY, TODAY), dayName(YESTERDAY, TODAY), dayName("2026-12-21", TODAY)]).toEqual(["Today", "Yesterday", "Monday"]);
  expect(photoDate(TODAY)).toBe("Fri 25 Dec");
  for (const d of [days([focus(TODAY, 60)]).today, days([focus(TODAY, 5)]).today, days([]).today]) expect(dayLine(d)).toBeTruthy();
});

it("calls it overdoing from a quarter more than the goal, between 15 minutes and an hour", () => {
  expect([30, 60, 120, 240, 360].map(overFrom)).toEqual([45, 75, 150, 300, 420]);
  expect(wentOver(days([focus(TODAY, 74)]).today)).toBe(false);
  expect(wentOver(days([focus(TODAY, 75)]).today)).toBe(true);
});
