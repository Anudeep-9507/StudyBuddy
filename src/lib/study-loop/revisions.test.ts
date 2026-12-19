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
