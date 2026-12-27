import { addDays, daysBetween, type ISODate } from "./dates";

/**
 * The Revision table (Stitch "StudyBuddy — Revision"): one row per studied topic with its spaced reps.
 * Pure, so the loader and the optimistic updates in the table share it.
 */

/** Subject colour, by the subject's place in the syllabus: brand, streak, sky, success, then round again. */
export type SubjectTone = "brand" | "streak" | "sky" | "success";
const TONES: readonly SubjectTone[] = ["brand", "streak", "sky", "success"];
export const subjectTone = (index: number): SubjectTone => TONES[((index % TONES.length) + TONES.length) % TONES.length];

export interface Rep {
  /** The revision row's id. */
  id: string;
  round: number;
  dueOn: ISODate;
  done: boolean;
}

export type NextRepStatus = "overdue" | "due" | "upcoming" | "mastered";

export interface RevisionRow {
  topicId: string;
  topic: string;
  subjectId: string | null;
  subject: string;
  tone: SubjectTone;
  learnedOn: ISODate;
  note: string | null;
  reps: Rep[];
  status: NextRepStatus;
  nextDueOn: ISODate | null;
}

export interface RevisionSubject {
  id: string;
  name: string;
  tone: SubjectTone;
}

/** Where a topic stands: its first open rep decides; none open means mastered. */
export function nextRep(reps: readonly Rep[], today: ISODate): { status: NextRepStatus; nextDueOn: ISODate | null } {
  const next = [...reps].sort((a, b) => a.round - b.round).find((r) => !r.done);
  if (!next) return { status: "mastered", nextDueOn: null };
  const d = daysBetween(today, next.dueOn);
  return { status: d < 0 ? "overdue" : d === 0 ? "due" : "upcoming", nextDueOn: next.dueOn };
}

/** A row with its reps changed, status recomputed. */
export function withReps(row: RevisionRow, reps: Rep[], today: ISODate): RevisionRow {
  return { ...row, reps, ...nextRep(reps, today) };
}

/** The rep a click toggles: the first open one ticks, the last done one un-ticks. Anything else is locked. */
export function repAction(reps: readonly Rep[], round: number): "complete" | "uncomplete" | null {
  const sorted = [...reps].sort((a, b) => a.round - b.round);
  const firstOpen = sorted.find((r) => !r.done);
  const lastDone = [...sorted].reverse().find((r) => r.done);
  if (firstOpen?.round === round) return "complete";
  if (lastDone?.round === round) return "uncomplete";
  return null;
}

/** When the rep after this one comes back once this one is done today: its gap is counted from today, as complete_revision does. */
export function nextAfterToday(dueOn: ISODate, nextDueOn: ISODate, today: ISODate): ISODate {
  return addDays(today, Math.max(1, daysBetween(dueOn, nextDueOn)));
}

const ORDER: Record<NextRepStatus, number> = { overdue: 0, due: 1, upcoming: 2, mastered: 3 };

/** Due and overdue first, then by the next rep's date, then mastered; ties by subject and topic. */
export function sortRows(rows: readonly RevisionRow[]): RevisionRow[] {
  return [...rows].sort(
    (a, b) =>
      ORDER[a.status] - ORDER[b.status] ||
      (a.nextDueOn ?? "").localeCompare(b.nextDueOn ?? "") ||
      a.subject.localeCompare(b.subject) ||
      a.topic.localeCompare(b.topic),
  );
}

export interface RevisionFilter {
  subjectId: string | "all";
  dueOnly: boolean;
  query: string;
}

/** Subject pill, "Due today only" (overdue counts as due) and the search over topic, subject and note. */
export function filterRows(rows: readonly RevisionRow[], f: RevisionFilter): RevisionRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (f.subjectId === "all" || r.subjectId === f.subjectId) &&
      (!f.dueOnly || r.status === "due" || r.status === "overdue") &&
      (!q || r.topic.toLowerCase().includes(q) || r.subject.toLowerCase().includes(q) || (r.note ?? "").toLowerCase().includes(q)),
  );
}

/** The topic that comes back first after today, for a day with nothing due. */
export function nextUpcoming(rows: readonly RevisionRow[]): (RevisionRow & { nextDueOn: ISODate }) | null {
  let next: (RevisionRow & { nextDueOn: ISODate }) | null = null;
  for (const r of rows) if (r.status === "upcoming" && r.nextDueOn && (!next || r.nextDueOn < next.nextDueOn)) next = { ...r, nextDueOn: r.nextDueOn };
  return next;
}

export const dueCount = (rows: readonly RevisionRow[]) => rows.filter((r) => r.status === "due" || r.status === "overdue").length;

/** "Dec 08": the design's short date. */
export function shortDate(iso: ISODate): string {
  const [y, m, d] = iso.split("-").map(Number);
  const month = new Date(Date.UTC(y, m - 1, d)).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  return `${month} ${String(d).padStart(2, "0")}`;
}

/** "(1d · 3d · 7d · 21d)" from the student's ladder. */
export const ladderCaption = (ladder: readonly number[]) => `(${ladder.map((n) => `${n}d`).join(" \u00b7 ")})`;

/** The Next Rep badge's words. */
export function nextRepLabel(row: Pick<RevisionRow, "status" | "nextDueOn">): string {
  if (row.status === "mastered") return "Mastered";
  if (row.status === "due") return "Due today";
  if (row.status === "overdue") return `Overdue \u00b7 ${shortDate(row.nextDueOn as ISODate)}`;
  return shortDate(row.nextDueOn as ISODate);
}
