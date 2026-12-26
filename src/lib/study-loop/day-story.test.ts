import { describe, expect, it } from "vitest";
import { buildDayStory, buildSlotStory, type StoryChange, type StorySession, type StorySlot } from "./day-story";

const DAY = "2026-12-26";
const zoned = { today: DAY, timeZone: "UTC" };
const at = (time: string, day = DAY) => `${day}T${time.length === 5 ? `${time}:00` : time}Z`;
const slot = (id: string, done: string | null = null): StorySlot => ({ id, title: id, startTime: "09:00:00", completedAt: done && at(done) });
const run = (slotId: string | null, from: string, to: string | null, minutes: number, more: Partial<StorySession> = {}): StorySession => ({
  id: `${slotId}@${from}`, slotId, about: null, isBreak: false, day: DAY, startedAt: at(from), endedAt: to && at(to), focusSeconds: Math.round(minutes * 60), ...more,
});
const line = (slotId: string | null, kind: string, time: string, detail: string | null = null, title = slotId ?? "x", day = DAY): StoryChange => ({ slotId, kind, title, detail, at: at(time, day) });
const story = (slots: StorySlot[], sessions: StorySession[], changes: StoryChange[] = [], day = DAY) => buildDayStory({ ...zoned, day, slots, sessions, changes });
const brief = (s: ReturnType<typeof story>) => s.map((e) => [e.time, e.title, e.detail ?? e.state, e.amount]);
const steps = (e: ReturnType<typeof story>[number]) => e.steps.map((s) => [s.time, s.gap ? "gap" : "", s.label, s.amount]);

describe("focus and breaks", () => {
  it("is one line for a slot that ran straight through", () => {
    const [e] = story([slot("Vectors", "09:50")], [run("Vectors", "09:00", "09:50", 50)]);
    expect([e.time, e.title, e.state, e.amount, e.steps]).toEqual(["9:00 AM", "Vectors", "done", "50 min", []]);
  });

  it("wires the breaks taken in a slot into it", () => {
    const [e] = story(
      [slot("Maths", "10:20")],
      [run("Maths", "09:00", "10:20", 60)],
      [line("Maths", "timer_break", "09:25"), line("Maths", "timer_extended", "09:28"), line("Maths", "timer_resumed", "09:30"), line("Maths", "timer_break", "09:45"), line("Maths", "timer_restarted", "09:46"), line("Maths", "timer_resumed", "10:00")],
    );
    expect(e.amount).toBe("1h");
    expect(steps(e)).toEqual([
      ["9:00 AM", "", "Focus", "25 min"],
      ["9:25 AM", "", "Break", "5 min"],
      ["9:30 AM", "", "Back to focus", "15 min"],
      ["9:45 AM", "", "Long break", "15 min"],
      ["10:00 AM", "", "Back to focus", "20 min"],
    ]);
  });

  it("wires runs of the same slot together, and only while nothing else came between", () => {
    const all = story(
      [slot("A", "15:20"), slot("B", "12:00")],
      [run("A", "09:00", "09:18", 18), run("A", "10:00", "10:22", 22), run("B", "11:00", "12:00", 60), run("A", "15:00", "15:20", 20)],
    );
    expect(brief(all)).toEqual([
      ["9:00 AM", "A", "stopped", "40 min"],
      ["11:00 AM", "B", "done", "1h"],
      ["3:00 PM", "A", "done", "20 min"],
    ]);
    expect(steps(all[0])).toEqual([
      ["9:00 AM", "", "Focus", "18 min"],
      ["10:00 AM", "gap", "Started again", "22 min"],
    ]);
  });

  it("folds quick starts and stops into one step", () => {
    const [e] = story([slot("A")], [run("A", "09:00", "09:00:20", 0.3), run("A", "09:01", "09:01:30", 0.5), run("A", "09:02", "09:02:05", 0.1), run("A", "09:05", "09:15", 10)]);
    expect(steps(e)).toEqual([
      ["9:00 AM", "", "Started, stopped \u00d73", "Under 1 min"],
      ["9:05 AM", "gap", "Started again", "10 min"],
    ]);
  });

  it("shows a break slot on its own, by its name or its length, and not a slip", () => {
    const rest = { isBreak: true };
    expect(
      brief(story([slot("b1"), slot("b2"), slot("b3")].map((s, i) => ({ ...s, title: ["Break", "Break", "Walk"][i] })), [run("b1", "09:00", "09:10", 0, rest), run("b2", "10:00", "10:30", 0, rest), run("b3", "11:00", "11:00:20", 0, rest), run("b3", "11:01", "11:06", 0, rest)])),
    ).toEqual([
      ["9:00 AM", "Break", null, "10 min"],
      ["10:00 AM", "Long break", null, "30 min"],
      ["11:01 AM", "Walk", null, "5 min"],
    ]);
  });

  it("starts over after a restart, and leaves what is still going open", () => {
    const [e] = story([slot("A")], [run("A", "09:00", null, 0)], [line("A", "timer_restarted", "09:10"), line("A", "timer_break", "09:20")]);
    expect([e.time, e.state, e.amount]).toEqual(["9:10 AM", "now", null]);
    expect(steps(e)).toEqual([
      ["9:10 AM", "", "Restarted", "10 min"],
      ["9:20 AM", "", "On a break", null],
    ]);
  });

  it("ends focus when its time was up, however late the run was closed", () => {
    const [e] = story([slot("A")], [run("A", "09:00", "13:00", 30)], [line("A", "timer_break", "09:10"), line("A", "timer_resumed", "09:15")]);
    expect(steps(e).map((s) => s[3])).toEqual(["10 min", "5 min", "20 min"]);
  });

  it("names a run by the log when its slot was removed", () => {
    const all = story([], [run(null, "09:00", "09:30", 30), run(null, "10:00", "10:20", 20)], [line("gone", "timer_started", "09:00:01", null, "Started Physics"), line("gone", "timer_started", "10:00:01", null, "Started Physics")]);
    expect(brief(all)).toEqual([["9:00 AM", "Physics", "stopped", "50 min"]]);
  });
});

describe("changes to the plan", () => {
  it("puts slots of a kind on one line, where they happened", () => {
    const added = ["A", "B", "C", "D", "E"].map((id, i) => line(id, "block_added", `08:0${i}`, "9:00 AM \u00b7 50 min"));
    expect(brief(story([slot("A", "09:50")], [run("A", "09:00", "09:50", 50)], [...added, line("B", "block_deleted", "10:00"), line("C", "block_skipped", "10:01")]))).toEqual([
      ["8:00 AM", "Added 5 slots", "A, B, C, 2 more", null],
      ["9:00 AM", "A", "done", "50 min"],
      ["10:00 AM", "Removed B", null, null],
      ["10:01 AM", "Skipped C", null, null],
    ]);
  });

  it("turns several edits in a row into one before and after", () => {
    const edits = [
      line("A", "block_edited", "08:00", "Start 9:00 AM \u2192 10:00 AM, length 50 min \u2192 1 h 05 min"),
      line("A", "block_reordered", "08:01", "Moved to 3 of 4, now starts 6:00 PM"),
    ];
    expect(brief(story([], [], edits))).toEqual([["8:00 AM", "Moved A", "From 9:00 AM to 6:00 PM", null]]);
    expect(brief(story([], [], [line("A", "block_edited", "08:00", "Length 1 h 05 min \u2192 50 min")]))).toEqual([["8:00 AM", "Changed A", "From 1 h 05 min to 50 min", null]]);
    // Added and then set up is only added, and added by mistake is nothing.
    expect(brief(story([], [], [line("A", "block_added", "07:59", "9:00 AM"), ...edits]))).toEqual([["7:59 AM", "Added A", null, null]]);
    expect(story([], [], [line("A", "block_added", "07:59"), line("A", "block_deleted", "08:00")])).toEqual([]);
  });

  it("leaves out renames, and slots that only made room for a break", () => {
    expect(story([], [], [line("A", "block_edited", "08:00", "Renamed from \u201cB\u201d"), line("A", "block_edited", "08:01", "start 10:00 AM \u2192 10:10 AM, to make room for Break")])).toEqual([]);
  });

  it("names other days as they are now, not as they were then", () => {
    const y = "2026-12-25";
    expect(brief(story([], [], [line("A", "block_moved", "10:00", "Moved to tomorrow", "A", y)], y))).toEqual([["10:00 AM", "Moved A", "To today", null]]);
    expect(brief(story([], [], [line("A", "block_moved", "10:00", "Moved here from today", "A", y)]))).toEqual([["Yesterday", "Moved A", "From yesterday", null]]);
  });
});

describe("a slot's own line", () => {
  const of = (sessions: StorySession[], changes: StoryChange[]) => buildSlotStory({ ...zoned, day: DAY, slot: slot("A"), sessions, changes });

  it("says what was done on it and where it was", () => {
    expect(of([run("A", "03:30", "03:42", 12, { day: "2026-12-25" })], [line("A", "block_added", "03:00", "9:00 AM"), line("A", "block_reordered", "04:00", "Moved to 2 of 3, now starts 11:00 AM")])).toEqual([
      "12 min focused yesterday",
      "Moved from 9:00 AM to 11:00 AM",
    ]);
  });

  it("is empty for a slot that was only added", () => {
    expect(of([], [line("A", "block_added", "03:00", "6:00 PM \u00b7 50 min")])).toEqual([]);
  });
});
