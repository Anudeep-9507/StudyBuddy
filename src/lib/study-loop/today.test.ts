import { describe, expect, it } from "vitest";
import { actualStart, afterBreak, breakPlace, buildAgenda, buildDaySummary, makeRoom, nextFreeStart, overlapping, passedBreaks, reorderSlots, shownTime, startsNow, stepWindow, type PlanItem } from "./today";

describe("the time a slot was started", () => {
  const run = (start: string, minutes: number | null, focus = (minutes ?? 0) * 60) => ({
    started_at: `2026-12-27T${start}:00Z`,
    ended_at: minutes === null ? null : new Date(Date.parse(`2026-12-27T${start}:00Z`) + minutes * 60_000).toISOString(),
    focus_seconds: focus,
  });
  const of = (runs: ReturnType<typeof run>[], slot: Pick<PlanItem, "kind" | "status"> = { kind: "session", status: "planned" }) => actualStart(slot, runs, "2026-12-27", "Asia/Kolkata");

  it("is the first real run, in the student's zone", () => {
    expect(of([])).toBeNull();
    expect(of([run("05:02", null)])).toBe("10:32");
    expect(of([run("09:00", 50), run("05:02", 20)])).toBe("10:32");
  });
  it("leaves out a run stopped within a minute", () => {
    expect(of([run("05:02", 0.5)])).toBeNull();
    expect(of([run("05:02", 0.5), run("06:00", null)])).toBe("11:30");
  });
  it("goes by the length of a break, which has no focus", () => {
    expect(of([run("05:02", 5, 0)], { kind: "break", status: "done" })).toBe("10:32");
    expect(of([run("05:02", 0.5, 0)], { kind: "break", status: "planned" })).toBeNull();
  });
  it("always has one for a finished slot that was run, and none from another day", () => {
    expect(of([run("05:02", 0.98)], { kind: "session", status: "done" })).toBe("10:32");
    expect(of([run("19:00", 50)])).toBeNull();
  });
  it("is shown instead of the planned time, and leaves the order alone", () => {
    const [a, b] = buildAgenda([
      { id: "b", kind: "session", title: "B", startTime: "10:00", status: "planned" },
      { id: "a", kind: "session", title: "A", startTime: "09:00", startedAt: "10:32", status: "done" },
    ]);
    expect([a.id, shownTime(a), a.time]).toEqual(["a", "10:32 AM", "9:00 AM"]);
    expect(shownTime(b)).toBe("10:00 AM");
  });
});

describe("a slot for right now", () => {
  it("starts within five minutes, either way", () => {
    const nine = 9 * 60;
    expect(["08:54", "08:55", "09:00", "09:05", "09:06"].map((t) => startsNow(t, nine))).toEqual([false, true, true, true, false]);
  });
});

describe("day summary", () => {
  it("sums today's sessions", () => {
    const s = buildDaySummary({
      goalMinutes: 120,
      sessions: [
        { focusSeconds: 1500, ended: true },
        { focusSeconds: 659, ended: false },
      ],
    });
    expect(s).toEqual({ goalMinutes: 120, doneMinutes: 35 });
  });
});

describe("agenda", () => {
  const item = (id: string, startTime: string | null, status: PlanItem["status"] = "planned"): PlanItem => ({
    id,
    kind: "session",
    title: id,
    startTime,
    durationMinutes: 50,
    status,
  });

  it("orders by time, untimed last, and marks now and next", () => {
    const agenda = buildAgenda(
      [item("late", "20:00:00"), item("loose", null), item("early", "07:00:00", "done"), item("mid", "18:30:00")],
      "mid",
    );
    expect(agenda.map((a) => [a.id, a.time, a.status, a.duration])).toEqual([
      ["early", "7:00 AM", "done", "50 min"],
      ["mid", "6:30 PM", "now", "50 min"],
      ["late", "8:00 PM", "next", "50 min"],
      ["loose", "", "planned", "50 min"],
    ]);
  });

  it("gives skipped slots a note", () => {
    expect(buildAgenda([item("a", "09:00", "skipped")])[0].note).toBe("Skipped");
  });
});

describe("reorderSlots", () => {
  const slot = (id: string, startTime: string | null, durationMinutes: number | null) => ({ id, startTime, durationMinutes });

  it("keeps the day's start and gaps while slots follow their own lengths", () => {
    const day = [slot("a", "09:00:00", 25), slot("b", "09:30:00", 90), slot("c", "11:00:00", 60)];
    expect(reorderSlots(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "10:35", "11:00"]);
  });

  it("gives an untimed slot a time only when it moves ahead of a timed one", () => {
    const day = [slot("a", "09:00", 60), slot("b", null, 30), slot("c", null, null)];
    expect(reorderSlots(day, ["a", "c", "b"]).map((b) => b.startTime)).toEqual(["09:00", null, null]);
    expect(reorderSlots(day, ["b", "a", "c"]).map((b) => b.startTime)).toEqual(["09:00", "09:30", null]);
  });
});

describe("nextFreeStart", () => {
  const at = (startTime: string | null, durationMinutes: number) => ({ startTime, durationMinutes });

  it("rounds the current time up when the day is free", () => {
    expect(nextFreeStart([], 50, 17 * 60 + 2)).toBe("17:05");
    expect(nextFreeStart([at("09:00", 60), at(null, 30)], 50, 17 * 60)).toBe("17:00");
  });

  it("takes the first gap that is long enough, else goes after the last slot", () => {
    const day = [at("19:00:00", 60), at("17:00:00", 52), at("18:20:00", 20)];
    expect(nextFreeStart(day, 25, 17 * 60 + 10)).toBe("17:55");
    expect(nextFreeStart(day, 50, 17 * 60 + 10)).toBe("20:00");
    expect(nextFreeStart(day, 10, 16 * 60)).toBe("16:00");
  });

  it("starts another day at 9 AM, or after what is already on it", () => {
    expect(nextFreeStart([], 50, null)).toBe("09:00");
    expect(nextFreeStart([at("07:00", 50)], 50, null)).toBe("07:50");
  });

  it("has no answer when the day is over", () => {
    expect(nextFreeStart([], 25, 23 * 60 + 58)).toBeNull();
    expect(nextFreeStart([at("23:00", 90)], 25, 22 * 60 + 50)).toBeNull();
  });
});

describe("overlapping", () => {
  const slots = [
    { startTime: "11:00:00", durationMinutes: 30 },
    { startTime: "10:00:00", durationMinutes: 50 },
    { startTime: null, durationMinutes: 50 },
  ];
  it("finds the first slot on at the same time, and lets slots touch", () => {
    expect(overlapping(slots, "09:30", 120)).toBe(slots[1]);
    expect(overlapping(slots, "10:49", 5)).toBe(slots[1]);
    expect(overlapping(slots, "10:50", 10)).toBeUndefined();
    expect(overlapping(slots, "11:30", 60)).toBeUndefined();
  });
});

describe("stepWindow", () => {
  it("shows everything that fits, else the slot in turn with the one before it", () => {
    expect(stepWindow(4, 6, 1)).toEqual({ from: 0, to: 4 });
    expect(stepWindow(9, 5, 0)).toEqual({ from: 0, to: 5 });
    expect(stepWindow(9, 5, 3)).toEqual({ from: 2, to: 7 });
    expect(stepWindow(9, 5, 8)).toEqual({ from: 4, to: 9 });
    expect(stepWindow(9, 0, 3)).toEqual({ from: 3, to: 4 });
  });
});

describe("break slots", () => {
  const slot = (id: string, startTime: string | null, durationMinutes = 50) => ({ id, startTime, durationMinutes });

  it("moves back to back slots on and lets a gap take up the rest", () => {
    const day = [slot("a", "09:00"), slot("b", "09:50"), slot("c", "10:40", 20), slot("d", "12:00")];
    expect(makeRoom(day, "09:50", 10)).toEqual([
      { id: "b", startTime: "10:00" },
      { id: "c", startTime: "10:50" },
    ]);
  });

  it("moves nothing when the break fits, and leaves slots that started before it", () => {
    expect(makeRoom([slot("a", "09:00"), slot("b", "10:00")], "09:50", 10)).toEqual([]);
    expect(makeRoom([slot("a", "09:00")], "09:20", 10)).toEqual([]);
  });

  it("gives up when the day has no room left", () => {
    expect(makeRoom([slot("a", "23:40", 10), slot("b", "23:50", 10)], "23:40", 20)).toBeNull();
  });

  const entry = (id: string, startTime: string, kind: PlanItem["kind"], status: PlanItem["status"] = "planned"): PlanItem => ({ id, kind, title: id, startTime, status });
  const day = [entry("a", "09:00", "session", "done"), entry("rest", "09:50", "break"), entry("b", "10:00", "session"), entry("late rest", "10:50", "break"), entry("c", "11:00", "session")];

  it("finds a break its place without asking", () => {
    const min = (list: PlanItem[]) => list.map((s) => ({ ...s, durationMinutes: s.kind === "break" ? 10 : 50 }));
    const plan = min([entry("a", "09:00", "session"), entry("b", "09:50", "session"), entry("c", "10:40", "session")]);
    // Nothing started: after the first slot, and the next break after the one following.
    expect(breakPlace(plan, null, 10, 540)).toEqual({ startTime: "09:50", after: "a" });
    expect(breakPlace(min([plan[0], entry("rest", "09:50", "break"), { ...plan[1], startTime: "10:00" }]), null, 10, 540)).toEqual({ startTime: "10:50", after: "b" });
    // One running: when it ends. One just finished: right now, before the next.
    expect(breakPlace(plan, { id: "a", endsAt: 605 }, 10, 560)).toEqual({ startTime: "10:05", after: "a" });
    const [a, ...rest] = plan;
    expect(breakPlace([{ ...a, status: "done" }, ...rest], null, 10, 590)).toEqual({ startTime: "09:50", before: "b" });
    // Nothing left to study: the next free time.
    expect(breakPlace([{ ...a, status: "done" }], null, 10, 590)).toEqual({ startTime: "09:50" });
    expect(breakPlace([], null, 10, 23 * 60 + 58)).toBeNull();
  });

  it("skips the break at the head of the day when the slot after it starts", () => {
    expect(passedBreaks(day, "b")).toEqual(["rest"]);
    expect(passedBreaks(day, "c")).toEqual([]);
    expect(passedBreaks(day, "rest")).toEqual([]);
  });

  it("offers the slot after a break only while the break is up next", () => {
    expect(afterBreak(buildAgenda(day))?.id).toBe("b");
    expect(afterBreak(buildAgenda(day.filter((s) => s.id !== "rest")))).toBeUndefined();
    expect(afterBreak(buildAgenda(day.slice(0, 2)))).toBeUndefined();
  });
});
