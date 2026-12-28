import { describe, expect, it } from "vitest";
import { buildNotices, isOnBreak, timerCue, type NoticeData } from "./notices";
import type { OpenSession } from "./session";
import { changeTimer, pomodoroPlan, type TimerChange } from "./timer";

const at = (time: string) => Date.parse(`2026-12-22T${time}:00Z`);
const slot = (id: string, startTime: string, date = "2026-12-22") => ({ id, title: `Slot ${id}`, date, startTime, durationMinutes: 50 });
const base: NoticeData = { timeZone: "UTC", serverNow: 0, slots: [], revisions: [], session: null, freeze: null, granted: null, friendRequests: [], viewerId: "me", roomInvites: [] };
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
  title: null, revisionId: null, mandatory: false,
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

  it("says Buddy kept the streak, on the day after only", () => {
    expect(buildNotices({ ...base, granted: { today: "2026-12-22" } }, at("09:00"), 5)).toMatchObject([{ title: "Buddy kept your streak", push: false }]);
    expect(buildNotices({ ...base, granted: { today: "2026-12-21" } }, at("09:00"), 5)).toEqual([]);
  });

  it("says a freeze kept the streak, on the day after only", () => {
    const freeze = { today: "2026-12-22", days: 1, left: 0 };
    expect(buildNotices({ ...base, freeze }, at("09:00"), 5)).toMatchObject([{ title: "A freeze kept your streak", body: "You missed yesterday. None left, so today counts.", push: false }]);
    expect(buildNotices({ ...base, freeze: { today: "2026-12-22", days: 2, left: 1 } }, at("09:00"), 5)[0].body).toBe("You missed 2 days. 1 freeze left.");
    expect(buildNotices({ ...base, freeze: { ...freeze, today: "2026-12-21" } }, at("09:00"), 5)).toEqual([]);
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
  const s = session().timer;
  const cue = (timer: OpenSession["timer"], from: string, to: string) => {
    const c = timerCue(timer, at(from), at(to));
    return c && [c.stage, c.ring];
  };
  const change = (timer: OpenSession["timer"], kind: TimerChange, time: string) => changeTimer(timer, kind, at(time));

  it("rings only when a planned break ends, not when focus does", () => {
    expect(cue(s, "09:10", "09:11")).toBeNull();
    expect(cue(s, "09:24", "09:25")).toEqual(["break", false]);
    expect(cue(s, "09:29", "09:30")).toEqual(["focus", true]);
    expect(cue(s, "09:54", "09:55")).toEqual(["done", false]);
    expect(cue(s, "09:55", "09:56")).toBeNull();
  });

  it("rings when the plan's last break ends, and for a break slot", () => {
    expect(cue({ ...s, segments: pomodoroPlan().slice(0, 2) }, "09:29", "09:30")).toEqual(["done", true]);
    expect(cue({ ...s, segments: [{ kind: "break", minutes: 10 }] }, "09:09", "09:10")).toEqual(["done", true]);
  });

  it("says a break slot is over, not a session", () => {
    expect(timerCue({ ...s, segments: [{ kind: "break", minutes: 10 }] }, at("09:09"), at("09:10"))?.title).toBe("Break\u2019s over");
  });

  it("rings once when a taken break runs out", () => {
    const rest = change(s, "break", "09:10");
    expect(cue(rest, "09:13", "09:14")).toBeNull();
    expect(cue(rest, "09:14", "09:15")).toEqual(["waiting", true]);
    expect(cue(rest, "09:15", "09:16")).toBeNull();
    // Resumed: the clock carries on without a sound.
    expect(cue(change(rest, "resume", "09:20"), "09:20", "09:21")).toBeNull();
  });

  it("moves the ring with a stretched, set or restarted break", () => {
    const rest = change(s, "break", "09:10");
    const longer = change(rest, "extend", "09:12");
    expect(cue(longer, "09:14", "09:16")).toBeNull();
    expect(cue(longer, "09:19", "09:20")).toEqual(["waiting", true]);
    // More minutes after it was already over: it rings again at the new end.
    const again = change(rest, "extend-long", "09:20");
    expect(cue(again, "09:20", "09:21")).toBeNull();
    expect(cue(again, "09:29", "09:30")).toEqual(["waiting", true]);
    const set = change(rest, { breakMinutes: 2 }, "09:13");
    expect(cue(set, "09:14", "09:15")).toEqual(["waiting", true]);
    const restarted = change(rest, "restart", "09:13");
    expect(cue(restarted, "09:14", "09:16")).toBeNull();
    expect(cue(restarted, "09:17", "09:18")).toEqual(["waiting", true]);
    // A planned break too.
    const planned = change(s, "extend", "09:27");
    expect(cue(planned, "09:29", "09:31")).toBeNull();
    expect(cue(planned, "09:34", "09:35")).toEqual(["focus", true]);
    // Skipped early: focus is back because the student said so.
    expect(cue(change(s, "resume", "09:27"), "09:27", "09:31")).toBeNull();
  });

  it("doesn't ring over focus for a break that ended while the laptop slept", () => {
    expect(cue(s, "09:27", "09:45")).toEqual(["focus", false]);
  });

  it("never rings for a stopwatch", () => {
    expect(cue({ ...s, technique: "stopwatch", segments: [] }, "09:00", "11:00")).toBeNull();
  });

  it("knows a break, planned or taken", () => {
    expect(isOnBreak(null, at("09:27"))).toBe(false);
    expect(isOnBreak(session(), at("09:10"))).toBe(false);
    expect(isOnBreak(session(), at("09:27"))).toBe(true);
    expect(isOnBreak(session({ pausedAt: at("09:10"), breakMinutes: 5 }), at("09:40"))).toBe(true);
  });

  it("lists a friend's invite, and keeps quiet about it during focus", () => {
    const invited = { ...base, roomInvites: [{ id: "i1", from: "Maya", room: "Club", code: "abc" }] };
    expect(buildNotices(invited, at("09:00"), 5)[0]).toMatchObject({ id: "invite:i1", title: "Maya invites you to Club", href: "/rooms?invite=abc&from=i1", push: true });
    expect(buildNotices({ ...invited, session: session() }, at("09:10"), 5)[0]).toMatchObject({ id: "invite:i1", push: false });
    expect(buildNotices({ ...invited, session: session() }, at("09:27"), 5).find((n) => n.id === "invite:i1")?.push).toBe(true);
  });

  it("lists a friend request until it is answered", () => {
    const [notice] = buildNotices({ ...base, friendRequests: [{ id: "f1", name: "Maya" }] }, at("09:00"), 5);
    expect(notice).toMatchObject({ id: "friend:f1", title: "Maya wants to be study mates", href: "/rooms", push: false });
  });
});
