import type { RevisionStatus } from "@/components/ui/RevisionItem";
import { daysBetween, weekdayShort, type ISODate } from "./dates";
import { roundLabel } from "./ladder";

/** An open revision round with its topic and subject names, as the Today loader reads it. */
export interface OpenRevision {
  id: string;
  topicId: string;
  topic: string;
  subjectId?: string | null;
  subject?: string | null;
  round: number;
  totalRounds: number;
  dueOn: ISODate;
}

export interface RevisionSlip {
  id: string;
  topicId: string;
  topic: string;
  subjectId?: string | null;
  subject?: string;
  round: string;
  when: string;
  status: RevisionStatus;
}

export interface RevisionInbox {
  due: RevisionSlip[];
  overdue: RevisionSlip[];
  /** One caption line about the next 7 days, or empty. */
  upcomingLine: string;
  /** Empty-state copy for when nothing is due or overdue. */
  emptyLine: string;
}

export function classifyRevision(dueOn: ISODate, today: ISODate): "due" | "overdue" | "upcoming" {
  const d = daysBetween(today, dueOn);
  return d === 0 ? "due" : d < 0 ? "overdue" : "upcoming";
}

function dayWord(dueOn: ISODate, today: ISODate): string {
  const d = daysBetween(today, dueOn);
  if (d === 1) return "tomorrow";
  return `on ${weekdayShort(dueOn)}`;
}

function names(list: string[]): string {
  return list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

function slip(r: OpenRevision, status: RevisionStatus, when: string): RevisionSlip {
  return {
    id: r.id,
    topicId: r.topicId,
    topic: r.topic,
    subjectId: r.subjectId,
    subject: r.subject ?? undefined,
    round: roundLabel(r.round, r.totalRounds),
    when,
    status,
  };
}

/**
 * Sorts open rounds into the revision inbox: due today, overdue (oldest first, shown collapsed) and one line about
 * the coming week. `open` may include rounds further out; only the next 7 days are summarised.
 */
export function buildRevisionInbox(open: readonly OpenRevision[], today: ISODate): RevisionInbox {
  // Rounds are revised in order, so only each topic's earliest open round matters here.
  const seen = new Set<string>();
  const byDate = [...open]
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.round - b.round || a.topic.localeCompare(b.topic))
    .filter((r) => (seen.has(r.topicId) ? false : (seen.add(r.topicId), true)));
  const due: RevisionSlip[] = [];
  const overdue: RevisionSlip[] = [];
  const upcoming: OpenRevision[] = [];
  for (const r of byDate) {
    const s = classifyRevision(r.dueOn, today);
    if (s === "due") due.push(slip(r, "due", "Today"));
    else if (s === "overdue") {
      const days = -daysBetween(today, r.dueOn);
      overdue.push(slip(r, "overdue", `${days} ${days === 1 ? "day" : "days"}`));
    } else upcoming.push(r);
  }

  let upcomingLine = "";
  let emptyLine = "Nothing to revise today. Mark a topic done and its first revision shows up here.";
  if (upcoming.length) {
    const first = upcoming[0];
    const sameDay = upcoming.filter((r) => r.dueOn === first.dueOn);
    const shown = sameDay.slice(0, 2).map((r) => r.topic);
    const thisWeek = upcoming.filter((r) => daysBetween(today, r.dueOn) <= 7);
    const more = Math.max(0, thisWeek.length - shown.length);
    const when = dayWord(first.dueOn, today);
    if (daysBetween(today, first.dueOn) <= 7) {
      upcomingLine = `Next: ${names(shown)} ${when}${more ? `, ${more} more this week` : ""}.`;
    }
    emptyLine = `Nothing to revise today. Your next one is ${first.topic}, ${when}.`;
  }
  return { due, overdue, upcomingLine, emptyLine };
}

export interface DoneRevision extends OpenRevision {
  completedOn: ISODate;
  outcome: "got_it" | "shaky" | null;
}

export interface RevisionCalendar {
  overdue: RevisionSlip[];
  due: RevisionSlip[];
  upcoming: RevisionSlip[];
  done: RevisionSlip[];
  /** One sentence on the last 30 days, or empty. */
  performance: string;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * The Revision screen: every topic's next open round (overdue, due today, upcoming) plus rounds revised in the last
 * 14 days, and a one-line summary of Got it versus Shaky over 30 days.
 */
export function buildRevisionCalendar(
  open: readonly OpenRevision[],
  done: readonly DoneRevision[],
  today: ISODate,
  relative: (d: ISODate, today: ISODate) => string,
): RevisionCalendar {
  const inbox = buildRevisionInbox(open, today);
  const seen = new Set<string>();
  const upcoming = [...open]
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.round - b.round)
    .filter((r) => (seen.has(r.topicId) ? false : (seen.add(r.topicId), true)))
    .filter((r) => classifyRevision(r.dueOn, today) === "upcoming")
    .map((r) => slip(r, "upcoming", capitalise(relative(r.dueOn, today).replace(/^on /, ""))));

  const recent = [...done]
    .filter((r) => daysBetween(r.completedOn, today) <= 14)
    .sort((a, b) => b.completedOn.localeCompare(a.completedOn))
    .map((r) => slip(r, "done", r.outcome === "shaky" ? "Revised, shaky" : "Revised"));

  const month = done.filter((r) => daysBetween(r.completedOn, today) <= 30);
  const shaky = month.filter((r) => r.outcome === "shaky").length;
  const performance = month.length
    ? `${month.length} ${month.length === 1 ? "revision" : "revisions"} in the last 30 days: ${month.length - shaky} got it, ${shaky} shaky.`
    : "";

  return { overdue: inbox.overdue, due: inbox.due, upcoming, done: recent, performance };
}
