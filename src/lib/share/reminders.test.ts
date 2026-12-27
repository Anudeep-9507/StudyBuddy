import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/study-loop/dates";
import { GAP_DAYS, lookOf, markActed, markClaimed, markOpened, markReminded, markTurnedDown, mayRemind, nextLine, NOTHING_REMINDED, noteVisit, pickReminder, type ReminderFacts, type ReminderKind, type ReminderLog } from "./reminders";

const day = (n: number) => addDays("2026-12-01", n);
const busy: ReminderFacts = { weekMinutes: 300, weekDays: 4, focusDays: 12 };
const fresh: ReminderFacts = { weekMinutes: 0, weekDays: 0, focusDays: 0 };
const at = { installed: false, studied: true };
const back = noteVisit(noteVisit(NOTHING_REMINDED, day(0)), day(1));

/** Opens the app every day and does the same with each reminder. */
function live(days: number, answer: (log: ReminderLog, kind: ReminderKind, today: string) => ReminderLog, facts = busy) {
  let log = NOTHING_REMINDED;
  const seen: { on: number; kind: ReminderKind }[] = [];
  for (let n = 0; n < days; n++) {
    log = noteVisit(log, day(n));
    const kind = pickReminder(log, day(n), facts, at);
    if (!kind) continue;
    seen.push({ on: n, kind });
    log = answer(markReminded(log, kind, day(n)), kind, day(n));
  }
  return seen;
}
/** Days between one kind and the next of it. */
const gaps = (seen: { on: number; kind: ReminderKind }[], kind: ReminderKind) => {
  const on = seen.filter((s) => s.kind === kind).map((s) => s.on);
  return on.slice(1).map((n, i) => n - on[i]);
};

describe("sharing reminders", () => {
  it("leaves the first day alone, however often the app is opened", () => {
    const first = noteVisit(noteVisit(NOTHING_REMINDED, day(0)), day(0));
    expect(first.visits).toBe(1);
    expect(pickReminder(first, day(0), busy, at)).toBeNull();
    expect(pickReminder(back, day(1), busy, at)).toBe("keep");
  });

  it("keeps two days between any two", () => {
    const log = markOpened(markReminded(back, "keep", day(1)), "keep", day(1));
    expect(mayRemind(log, day(GAP_DAYS))).toBe(false);
    expect(mayRemind(log, day(1 + GAP_DAYS))).toBe(true);
  });

  it("only asks for what fits", () => {
    const log = markActed(back, "keep", day(1));
    expect(pickReminder(log, day(1), fresh, at)).toBeNull();
    expect(pickReminder(log, day(1), busy, at)).toBe("stats");
    expect(pickReminder(log, day(1), { ...busy, weekDays: 2 }, at)).toBe("mate");
    expect(pickReminder(back, day(1), fresh, { ...at, installed: true })).toBeNull();
  });

  it("asks to share only after some study", () => {
    expect(pickReminder(markActed(back, "keep", day(1)), day(1), busy, { ...at, studied: false })).toBeNull();
  });

  it("slows down when each one is let go", () => {
    const seen = live(60, (log) => log);
    expect(seen.map((s) => s.kind).slice(0, 4)).toEqual(["keep", "stats", "mate", "tell"]);
    // Every two days at first, then every four.
    expect(seen.map((s) => s.on).slice(0, 5)).toEqual([1, 3, 7, 11, 15]);
    expect(Math.min(...gaps(seen, "stats"))).toBeGreaterThanOrEqual(14);
  });

  it("rests a month after a no, and does come back", () => {
    const seen = live(200, markTurnedDown);
    expect(Math.min(...gaps(seen, "tell"))).toBeGreaterThanOrEqual(30);
    expect(gaps(seen, "tell").length).toBeGreaterThan(3);
  });

  it("comes back after a week when it was opened", () => {
    const only = { ...busy, weekDays: 0, focusDays: 3 };
    expect(new Set(gaps(live(60, markOpened, only), "mate"))).toEqual(new Set([7]));
  });

  it("asks weekly for the week, every two weeks for a friend, every three to tell someone, and once for a bookmark", () => {
    const seen = live(200, markActed);
    expect(seen.filter((s) => s.kind === "keep")).toHaveLength(1);
    for (const [kind, days] of [["stats", 7], ["mate", 14], ["tell", 21]] as const) {
      expect(Math.min(...gaps(seen, kind))).toBeGreaterThanOrEqual(days);
      expect(Math.max(...gaps(seen, kind))).toBeLessThanOrEqual(days + 4);
    }
  });

  it("asks about a bookmark again until it was seen", () => {
    const said = markClaimed(markOpened(markReminded(back, "keep", day(1)), "keep", day(1)));
    expect(pickReminder(said, day(8), fresh, at)).toBe("keep");
    const seen = markActed(said, "keep", day(8));
    expect(seen.claimed).toBe(false);
    expect(pickReminder(seen, day(300), fresh, at)).toBeNull();
  });

  it("clears the bell when it is answered", () => {
    const shown = markReminded(back, "tell", day(1));
    expect(shown.bell).toEqual({ kind: "tell", day: day(1) });
    expect(markOpened(shown, "tell", day(1)).bell).toBeNull();
    expect(markTurnedDown(shown, "tell", day(1)).bell).toBeNull();
    expect(markActed(shown, "stats", day(1)).bell).not.toBeNull();
  });

  it("takes turns between the bubble, the card and the window", () => {
    let log = back;
    const looks = [0, 1, 2, 3].map((n) => {
      const look = lookOf(log, true);
      log = markReminded(log, "stats", day(n));
      return look;
    });
    expect(looks).toEqual(["bubble", "card", "window", "bubble"]);
    expect(lookOf(back, false)).toBe("card");
  });

  it("never says the same line twice in a row", () => {
    const log = markReminded(back, "mate", day(1), 1);
    for (const random of [0, 0.3, 0.6, 0.99]) expect([0, 2]).toContain(nextLine(log, "mate", 3, random));
    expect(nextLine(back, "mate", 3, 0.99)).toBe(2);
  });

  it("reads what an earlier version kept", () => {
    const old = { ...back, kinds: { keep: { on: day(1), times: 1, no: 0, done: null } } } as unknown as ReminderLog;
    expect(pickReminder(old, day(9), busy, at)).toBe("stats");
  });
});
