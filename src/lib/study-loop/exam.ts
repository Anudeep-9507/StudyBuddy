import { daysBetween, type ISODate } from "./dates";

/** What someone is working towards. Only "exam" needs a date; the rest may have one. */
export type AimKind = "exam" | "school" | "skill" | "work" | "habit" | "other";
export const AIM_KINDS: readonly AimKind[] = ["exam", "school", "skill", "work", "habit", "other"];

/**
 * What the student is working towards: an exam, or a goal of another kind. Kept in exam_plans, which predates the
 * other kinds, so the names here still say exam.
 */
export interface Exam {
  kind: AimKind;
  name: string;
  /** The exam day or the goal's date. Only an exam must have one. */
  date: ISODate | null;
  /** The day the countdown bar starts from. */
  startsOn: ISODate;
}

export type ExamPlan =
  | { status: "set"; exam: Exam }
  /**
   * "unasked": Today still asks about an exam. "none": nothing to count down to (said "Not now", or skipped naming
   * their goal). `kind` is what they said they are working towards, when they said.
   */
  | { status: "unasked" | "none"; kind: AimKind | null; suggestion: ExamSuggestion };

/** The words each kind uses, so a habit never reads like an exam. */
export const AIM_WORDS: Record<
  AimKind,
  { choice: string; noun: string; name: string; placeholder: string; date: string; end: string; start: string }
> = {
  exam: { choice: "An exam or test", noun: "exam", name: "Exam", placeholder: "UPSC Prelims, GATE, finals", date: "Exam date", end: "Exam", start: "Preparing since" },
  school: { choice: "School or college", noun: "goal", name: "Your win", placeholder: "Top grades in science", date: "By when (optional)", end: "Goal", start: "Started" },
  skill: { choice: "Learning a new skill", noun: "goal", name: "Your goal", placeholder: "Hold a chat in Spanish", date: "By when (optional)", end: "Goal", start: "Started" },
  work: { choice: "Work or a project", noun: "project", name: "Your project", placeholder: "Launch my portfolio", date: "Due (optional)", end: "Due", start: "Started" },
  habit: { choice: "A daily habit", noun: "habit", name: "Your habit", placeholder: "Read every evening", date: "Keep it until (optional)", end: "Until", start: "Started" },
  other: { choice: "Something else", noun: "goal", name: "Your goal", placeholder: "Finish what I started", date: "By when (optional)", end: "Goal", start: "Started" },
};

/** "Day 12": which day of the goal today is, counting the day it started as day 1. */
export function dayOf(startsOn: ISODate, today: ISODate): number {
  return Math.max(1, daysBetween(startsOn, today) + 1);
}

/** What Syllabus already says about the exam, to start the form with. */
export interface ExamSuggestion {
  name: string;
  date: ISODate | null;
}

export const EXAM_NAME_MAX = 60;

export interface ExamCountdown {
  phase: "ahead" | "close" | "today" | "past";
  /** Whole days until the exam; negative once it has passed. */
  daysLeft: number;
  /** How far today is from the start to the exam, 0 to 1. */
  share: number;
  /** "32", with the words that follow it; null when the headline is words only. */
  count: number | null;
  headline: string;
}

/** Days before the exam when the countdown turns amber. */
const CLOSE_DAYS = 7;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function examCountdown(exam: { date: ISODate; startsOn: ISODate }, today: ISODate): ExamCountdown {
  const daysLeft = daysBetween(today, exam.date);
  const total = daysBetween(exam.startsOn, exam.date);
  const gone = daysBetween(exam.startsOn, today);
  const share = daysLeft <= 0 || total <= 0 ? 1 : Math.min(1, Math.max(0, gone / total));
  if (daysLeft < 0) return { phase: "past", daysLeft, share, count: null, headline: `${plural(-daysLeft, "day")} ago` };
  if (daysLeft === 0) return { phase: "today", daysLeft, share, count: null, headline: "It\u2019s today" };
  return {
    phase: daysLeft <= CLOSE_DAYS ? "close" : "ahead",
    daysLeft,
    share,
    count: daysLeft,
    headline: `${daysLeft === 1 ? "day" : "days"} left`,
  };
}

/** "4 weeks 4 days", for a countdown long enough to think of in weeks; null under two weeks. */
export function inWeeks(days: number): string | null {
  if (days < 14) return null;
  const rest = days % 7;
  return `${plural(Math.floor(days / 7), "week")}${rest ? ` ${plural(rest, "day")}` : ""}`;
}

/** "22 Jan", with the year when it isn't this one. */
export function examDay(d: ISODate, today: ISODate): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

function isDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const at = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === d;
}

/** What is wrong with an exam or goal someone typed, or null. */
export function examProblem(exam: Exam, today: ISODate): string | null {
  const isExam = exam.kind === "exam";
  const name = exam.name.trim();
  if (!AIM_KINDS.includes(exam.kind)) return "Pick what you\u2019re working towards.";
  if (!name) return isExam ? "Name the exam." : `Name your ${AIM_WORDS[exam.kind].noun}.`;
  if (name.length > EXAM_NAME_MAX) return `Keep the name under ${EXAM_NAME_MAX} characters.`;
  if (exam.date === null || (!isExam && exam.date === "")) {
    if (isExam) return "Pick the exam date.";
  } else {
    if (!isDate(exam.date)) return isExam ? "Pick the exam date." : "Pick a date, or leave it empty.";
    if (exam.date < today) return isExam ? "Pick an exam date that hasn\u2019t passed." : "Pick a date that hasn\u2019t passed.";
  }
  if (!isDate(exam.startsOn)) return "Pick the day you started preparing.";
  if (exam.startsOn > today) return "The day you started can\u2019t be after today.";
  return null;
}

/** The exam named on the most subjects, and its date when one has it. A date that has passed is no use. */
export function suggestExam(subjects: { label: string | null; date: ISODate | null }[], today: ISODate): ExamSuggestion {
  const counts = new Map<string, number>();
  for (const s of subjects) if (s.label?.trim()) counts.set(s.label.trim(), (counts.get(s.label.trim()) ?? 0) + 1);
  let name = "";
  for (const [label, n] of counts) if (n > (counts.get(name) ?? 0)) name = label;
  const dates = subjects.filter((s) => (s.label?.trim() ?? "") === name && s.date && s.date >= today).map((s) => s.date as string);
  return { name, date: dates.sort()[0] ?? null };
}
