import { describe, expect, it } from "vitest";
import {
  filterRows,
  ladderCaption,
  nextAfterToday,
  nextRep,
  nextRepLabel,
  nextUpcoming,
  repAction,
  shortDate,
  sortRows,
  subjectTone,
  type Rep,
  type RevisionRow,
} from "./revision-table";

const reps = (done: number, dues = ["2026-12-14", "2026-12-16", "2026-12-20", "2026-12-24"]): Rep[] =>
  dues.map((dueOn, i) => ({ id: `r${i + 1}`, round: i + 1, dueOn, done: i < done }));

const row = (over: Partial<RevisionRow>): RevisionRow => ({
  topicId: "t",
  topic: "Topic",
  subjectId: "s1",
  subject: "Organic Chem",
  tone: "brand",
  learnedOn: "2026-12-13",
  note: null,
  reps: [],
  status: "upcoming",
  nextDueOn: "2026-12-24",
  ...over,
});

describe("revision table", () => {
  it("classifies the next rep", () => {
    expect(nextRep(reps(2), "2026-12-20")).toEqual({ status: "due", nextDueOn: "2026-12-20" });
    expect(nextRep(reps(1), "2026-12-20")).toEqual({ status: "overdue", nextDueOn: "2026-12-16" });
    expect(nextRep(reps(3), "2026-12-20")).toEqual({ status: "upcoming", nextDueOn: "2026-12-24" });
    expect(nextRep(reps(4), "2026-12-20")).toEqual({ status: "mastered", nextDueOn: null });
  });

  it("only the first open rep ticks and only the last done rep un-ticks", () => {
    expect(repAction(reps(2), 3)).toBe("complete");
    expect(repAction(reps(2), 2)).toBe("uncomplete");
    expect(repAction(reps(2), 1)).toBeNull();
    expect(repAction(reps(2), 4)).toBeNull();
    expect(repAction(reps(0), 1)).toBe("complete");
    expect(repAction(reps(4), 4)).toBe("uncomplete");
  });

  it("sorts due work first and filters by subject, due and search", () => {
    const rows = [
      row({ topicId: "a", status: "mastered", nextDueOn: null }),
      row({ topicId: "b", status: "upcoming", nextDueOn: "2026-12-22", subjectId: "s2", note: "Nernst equation" }),
      row({ topicId: "c", status: "due", nextDueOn: "2026-12-20" }),
      row({ topicId: "d", status: "overdue", nextDueOn: "2026-12-18" }),
    ];
    expect(sortRows(rows).map((r) => r.topicId)).toEqual(["d", "c", "b", "a"]);
    expect(filterRows(rows, { subjectId: "all", dueOnly: true, query: "" }).map((r) => r.topicId)).toEqual(["c", "d"]);
    expect(filterRows(rows, { subjectId: "s2", dueOnly: false, query: "" }).map((r) => r.topicId)).toEqual(["b"]);
    expect(filterRows(rows, { subjectId: "all", dueOnly: false, query: "nernst" }).map((r) => r.topicId)).toEqual(["b"]);
  });

  it("formats like the design", () => {
    expect(shortDate("2026-12-08")).toBe("Dec 08");
    expect(ladderCaption([1, 3, 7, 21])).toBe("(1d \u00b7 3d \u00b7 7d \u00b7 21d)");
    expect(nextRepLabel({ status: "due", nextDueOn: "2026-12-20" })).toBe("Due today");
    expect(nextRepLabel({ status: "upcoming", nextDueOn: "2026-12-24" })).toBe("Dec 24");
    expect(subjectTone(5)).toBe("streak");
  });
});

describe("nextUpcoming", () => {
  const row = (topic: string, status: RevisionRow["status"], nextDueOn: string | null) => ({ topic, status, nextDueOn }) as RevisionRow;
  it("finds the topic that comes back first, leaving out what is due or finished", () => {
    const rows = [row("Late", "overdue", "2026-12-01"), row("Far", "upcoming", "2026-12-30"), row("Vectors", "upcoming", "2026-12-28"), row("Known", "mastered", null)];
    expect(nextUpcoming(rows)?.topic).toBe("Vectors");
    expect(nextUpcoming(rows.slice(3))).toBeNull();
  });
});

describe("nextAfterToday", () => {
  it("keeps the gap between reps, counted from the day it is done", () => {
    expect(nextAfterToday("2026-12-20", "2026-12-24", "2026-12-22")).toBe("2026-12-26");
    expect(nextAfterToday("2026-12-20", "2026-12-20", "2026-12-22")).toBe("2026-12-23");
  });
});
