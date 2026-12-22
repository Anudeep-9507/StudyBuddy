import { daysBetween, type ISODate } from "./dates";

/** The exam a student is preparing for. */
export interface Exam {
  name: string;
  date: ISODate;
  /** The day the countdown bar starts from. */
  startsOn: ISODate;
}

export type ExamPlan =
  | { status: "set"; exam: Exam }
  /** "unasked": Today still asks. "none": they said they aren't preparing for one. */
  | { status: "unasked" | "none"; suggestion: ExamSuggestion };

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

export function examCountdown(exam: Exam, today: ISODate): ExamCountdown {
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

/** What is wrong with an exam someone typed, or null. */
export function examProblem(exam: Exam, today: ISODate): string | null {
  const name = exam.name.trim();
  if (!name) return "Name the exam.";
  if (name.length > EXAM_NAME_MAX) return `Keep the name under ${EXAM_NAME_MAX} characters.`;
  if (!isDate(exam.date)) return "Pick the exam date.";
  if (exam.date < today) return "Pick an exam date that hasn\u2019t passed.";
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
