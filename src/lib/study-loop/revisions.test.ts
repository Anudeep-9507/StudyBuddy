import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { buildRevisionInbox, type OpenRevision } from "./revisions";

const today = "2026-12-19"; // a Saturday
let n = 0;
const rev = (topic: string, offset: number, round = 1): OpenRevision => ({
  id: `r${++n}`,
  topicId: `t${n}`,
  topic,
  subject: "Physics",
  round,
  totalRounds: 5,
  dueOn: addDays(today, offset),
});

describe("revision inbox", () => {
  it("splits due, overdue and upcoming", () => {
    const inbox = buildRevisionInbox(
      [rev("Vectors", 1), rev("Kinematics", -2, 3), rev("Optics", 0, 2), rev("Waves", -1), rev("Gravitation", 1), rev("SHM", 4)],
      today,
    );
    expect(inbox.due.map((r) => [r.topic, r.when, r.round])).toEqual([["Optics", "Today", "Revision 2 of 5"]]);
    expect(inbox.overdue.map((r) => [r.topic, r.when])).toEqual([
      ["Kinematics", "2 days"],
      ["Waves", "1 day"],
    ]);
    expect(inbox.upcomingLine).toBe("Next: Gravitation and Vectors tomorrow, 1 more this week.");
  });

  it("shows only each topic's earliest open round", () => {
    const optics = rev("Optics", 0, 1);
    const later = { ...rev("Optics", 2, 2), topicId: optics.topicId };
    const inbox = buildRevisionInbox([optics, later], today);
    expect(inbox.due).toHaveLength(1);
    expect(inbox.upcomingLine).toBe("");
  });

  it("names the weekday when the next one isn't tomorrow", () => {
    const inbox = buildRevisionInbox([rev("Vectors", 3)], today);
    expect(inbox.upcomingLine).toBe("Next: Vectors on Tue.");
    expect(inbox.emptyLine).toBe("Nothing to revise today. Your next one is Vectors, on Tue.");
  });

  it("says what will appear when nothing is scheduled", () => {
    const inbox = buildRevisionInbox([], today);
    expect(inbox.upcomingLine).toBe("");
    expect(inbox.emptyLine).toMatch(/Mark a topic done/);
  });
});

describe("revision calendar", () => {
  it("lists next rounds, recent revisions and a performance line", async () => {
    const { buildRevisionCalendar } = await import("./revisions");
    const { relativeDay } = await import("./dates");
    const a = rev("Vectors", 1);
    const a2 = { ...rev("Vectors", 5, 2), topicId: a.topicId };
    const cal = buildRevisionCalendar(
      [a, a2, rev("Optics", 0), rev("Waves", -1)],
      [
        { ...rev("Kinematics", -3), completedOn: addDays(today, -1), outcome: "got_it" },
        { ...rev("SHM", -3), completedOn: addDays(today, -2), outcome: "shaky" },
      ],
      today,
      relativeDay,
    );
    expect(cal.due.map((r) => r.topic)).toEqual(["Optics"]);
    expect(cal.overdue.map((r) => r.topic)).toEqual(["Waves"]);
    expect(cal.upcoming.map((r) => [r.topic, r.when])).toEqual([["Vectors", "Tomorrow"]]);
    expect(cal.done.map((r) => [r.topic, r.when])).toEqual([
      ["Kinematics", "Revised"],
      ["SHM", "Revised, shaky"],
    ]);
    expect(cal.performance).toBe("2 revisions in the last 30 days: 1 got it, 1 shaky.");
  });
});
