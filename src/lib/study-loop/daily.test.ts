import { describe, expect, it } from "vitest";
import { matchDaily, planRepeat, type DailySlot, type RepeatSlot } from "./daily";

const slot = (id: string, title: string, start: string, topic: string | null = null): DailySlot => ({
  id,
  kind: "session",
  title,
  start_time: start,
  subject_id: null,
  topic_id: topic,
});

describe("matchDaily", () => {
  it("matches a slot to its routine block, whichever way the time is written", () => {
    const blocks = [slot("", "Maths", "09:00"), slot("", "Physics", "10:00")];
    expect([...matchDaily([slot("a", "Physics", "10:00:00"), slot("b", "Essay", "09:00:00")], blocks)]).toEqual([["a", 1]]);
  });

  it("tells twins apart by their time", () => {
    const blocks = [slot("", "Maths", "09:00"), slot("", "Maths", "17:00")];
    const found = matchDaily([slot("late", "Maths", "17:00:00"), slot("early", "Maths", "09:00:00")], blocks);
    expect(found.get("late")).toBe(1);
    expect(found.get("early")).toBe(0);
  });

  it("follows a slot whose time changed on one day, but not when two could be meant", () => {
    const blocks = [slot("", "Maths", "09:00")];
    expect(matchDaily([slot("a", "Maths", "11:00:00")], blocks).get("a")).toBe(0);
    expect(matchDaily([slot("a", "Maths", "11:00:00"), slot("b", "Maths", "12:00:00")], blocks).size).toBe(0);
    // An extra one beside the repeating one is just extra.
    expect([...matchDaily([slot("x", "Maths", "17:00:00"), slot("a", "Maths", "09:00:00")], blocks)]).toEqual([["a", 0]]);
  });

  it("keeps slots on different topics apart", () => {
    expect(matchDaily([slot("a", "Maths", "09:00", "t1")], [slot("", "Maths", "09:00", "t2")]).size).toBe(0);
  });
});

describe("planRepeat", () => {
  const at = (id: string, title: string, start: string, more: Partial<RepeatSlot> = {}): RepeatSlot => ({
    ...slot(id, title, start),
    duration_minutes: 60,
    position: 1,
    status: "planned",
    ...more,
  });
  const maths = slot("", "Maths", "09:00");
  const times = (p: ReturnType<typeof planRepeat>) => p.copies.map((c) => [c.slot.id, c.startTime]);

  it("leaves out slots that repeat daily and are there already, even at another time", () => {
    const from = [at("m", "Maths", "09:00:00"), at("e", "Essay", "10:00:00")];
    expect(times(planRepeat(from, [at("m2", "Maths", "09:00:00")], [maths], false))).toEqual([["e", "10:00"]]);
    expect(times(planRepeat(from, [at("m2", "Maths", "14:00:00")], [maths], false))).toEqual([["e", "10:00"]]);
  });

  it("starts a copy at the next free time when its own is taken", () => {
    const from = [at("e", "Essay", "09:30:00"), at("r", "Reading", "10:30:00")];
    const p = planRepeat(from, [at("m2", "Maths", "09:00:00")], [maths], false);
    expect(times(p)).toEqual([["e", "10:00"], ["r", "11:00"]]);
    expect(p.moved).toBe(2);
  });

  it("replaces the other planned slots, mandatory or not, but never daily or finished ones", () => {
    const to = [at("m2", "Maths", "09:00:00"), at("old", "Old", "10:00:00"), at("done", "Done", "12:00:00", { status: "done" })];
    const p = planRepeat([at("e", "Essay", "10:00:00")], to, [maths], true);
    expect(p.remove).toEqual(["old"]);
    expect(times(p)).toEqual([["e", "10:00"]]);
  });

  it("adds nothing the second time", () => {
    const from = [at("e", "Essay", "10:00:00")];
    expect(planRepeat(from, [at("e2", "Essay", "10:00:00")], [], false).copies).toEqual([]);
  });

  it("copies a daily slot the day is missing, as daily", () => {
    expect(planRepeat([at("m", "Maths", "09:00:00")], [], [maths], false).copies).toMatchObject([{ startTime: "09:00", daily: true }]);
  });

  it("leaves out what has no free time before midnight", () => {
    const p = planRepeat([at("e", "Essay", "23:00:00")], [at("late", "Late", "22:30:00", { duration_minutes: 90 })], [], false);
    expect(p).toMatchObject({ copies: [], noRoom: 1 });
  });
});
