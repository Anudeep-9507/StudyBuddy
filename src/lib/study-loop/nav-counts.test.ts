import { describe, expect, it } from "vitest";
import { navCounts } from "./nav-counts";
import type { NoticeData } from "./notices";
import type { OpenSession } from "./session";

const TODAY = "2026-12-28";
const slot = (id: string, more: Partial<NoticeData["slots"][number]> = {}) => ({ id, title: id, date: TODAY, startTime: "10:00:00", durationMinutes: 50, ...more });
const nothing = { slots: [], session: null, friendRequests: [] };

describe("navCounts", () => {
  it("counts today's slots that are still to start, without breaks and the running one", () => {
    const slots = [slot("a"), slot("b"), slot("rest", { isBreak: true }), slot("c", { date: "2026-12-29" })];
    expect(navCounts({ ...nothing, slots }, [], 0, TODAY).slots).toBe(2);
    expect(navCounts({ ...nothing, slots, session: { planItemId: "a" } as OpenSession }, [], 0, TODAY).slots).toBe(1);
  });

  it("counts a revision on Revision or on Calendar, never on both", () => {
    const rounds = [
      { topicId: "late", dueOn: "2026-12-25" },
      { topicId: "late", dueOn: "2026-12-27" },
      { topicId: "late", dueOn: TODAY },
      { topicId: "now", dueOn: TODAY },
    ];
    expect(navCounts(nothing, rounds, 0, TODAY)).toMatchObject({ due: 1, overdue: 2 });
  });

  it("is all zeros when there is nothing to do", () => {
    expect(navCounts(nothing, [], 0, TODAY)).toEqual({ slots: 0, started: 0, due: 0, overdue: 0, requests: 0 });
  });
});
