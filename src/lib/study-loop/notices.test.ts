import { describe, expect, it } from "vitest";
import { buildNotices, isOnBreak, timerCue, timerStage, type NoticeData } from "./notices";
import type { OpenSession } from "./session";

const at = (time: string) => Date.parse(`2026-12-22T${time}:00Z`);
const slot = (id: string, startTime: string, date = "2026-12-22") => ({ id, title: `Slot ${id}`, date, startTime, durationMinutes: 50 });
const base: NoticeData = { timeZone: "UTC", serverNow: 0, slots: [], revisions: [], session: null };
const session = (over: Partial<OpenSession["timer"]> = {}): OpenSession => ({
  id: "s1",
  timer: {
    technique: "pomodoro",
    segments: [
      { kind: "focus", minutes: 25 },
      { kind: "break", minutes: 5 },
      { kind: "focus", minutes: 25 },
    ],
    startedAt: at("09:00"),
    pausedMs: 0,
    pausedAt: null,
    ...over,
  },
  subjectId: null,
  subject: null,
  topicId: null,
  topic: null,
  planItemId: "a",
  revisionId: null,
});

describe("buildNotices", () => {
  const data = { ...base, slots: [slot("a", "10:00:00"), slot("b", "11:00:00"), slot("c", "10:00:00", "2026-12-23")] };

  it("announces a slot from its lead time, once, and keeps listing it when it is late", () => {
    expect(buildNotices(data, at("09:54"), 5)).toEqual([]);
    const soon = buildNotices(data, at("09:55"), 5);
    expect(soon.map((n) => [n.title, n.push])).toEqual([["Slot a starts in 5 min", true]]);
    const late = buildNotices(data, at("10:10"), 5);
    expect(late.map((n) => [n.title, n.push])).toEqual([["Slot a hasn\u2019t started", false]]);
    expect(late[0].id).toBe(soon[0].id);
  });

  it("never pushes with reminders off, and waits for the start with no lead", () => {
    expect(buildNotices(data, at("09:57"), null).map((n) => n.push)).toEqual([false]);
    expect(buildNotices(data, at("09:59"), 0)).toEqual([]);
    expect(buildNotices(data, at("10:00"), 0)[0]).toMatchObject({ title: "Slot a starts now", push: true });
  });

  it("leaves out the running slot and uses the student's own day", () => {
    expect(buildNotices({ ...data, session: session() }, at("10:00"), 5)).not.toContainEqual(expect.objectContaining({ kind: "slot" }));
    // 04:30 UTC is 10:00 in India.
    expect(buildNotices({ ...data, timeZone: "Asia/Kolkata" }, at("04:30"), 5).map((n) => n.title)).toEqual(["Slot a starts now"]);
  });

  it("sums up due revisions", () => {
    const revisions = [
      { topic: "Cells", dueOn: "2026-12-20" },
      { topic: "Waves", dueOn: "2026-12-22" },
      { topic: "Acids", dueOn: "2026-12-22" },
    ];
    expect(buildNotices({ ...base, revisions }, at("08:00"), 5)[0]).toMatchObject({
      title: "3 revisions due, 1 overdue",
      body: "Cells, Waves and 1 more.",
      href: "/revision",
    });
  });
});

describe("timer cues", () => {
  const cue = (s: OpenSession, from: string, to: string) => timerCue(s, timerStage(s, at(from)), timerStage(s, at(to)))?.title ?? null;

  it("rings when the timer moves on by itself", () => {
    expect(cue(session(), "09:24", "09:25")).toBe("Break time");
    expect(cue(session(), "09:29", "09:30")).toBe("Back to focus");
    expect(cue(session(), "09:54", "09:55")).toBe("Session done");
    expect(cue(session({ pausedAt: at("09:10"), breakMinutes: 5 }), "09:14", "09:15")).toBe("Break\u2019s over");
  });

  it("stays quiet when the student changed it", () => {
    expect(timerCue(session(), "0", "rest")).toBeNull();
    expect(timerCue(session(), "over", "0")).toBeNull();
    expect(timerCue(session(), "2", "0")).toBeNull();
  });

  it("knows a break, planned or taken", () => {
    expect(isOnBreak(null, at("09:27"))).toBe(false);
    expect(isOnBreak(session(), at("09:10"))).toBe(false);
    expect(isOnBreak(session(), at("09:27"))).toBe(true);
    expect(isOnBreak(session({ pausedAt: at("09:10"), breakMinutes: 5 }), at("09:40"))).toBe(true);
  });
});
