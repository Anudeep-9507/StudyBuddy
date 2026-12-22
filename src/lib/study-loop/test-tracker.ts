import { daysBetween, type ISODate } from "./dates";
import type { SubjectTone } from "./revision-table";

/** The test tracker: the tests a student has coming up or has taken, and their marks. Pure, so forms and actions share it. */

export interface TestResult {
  /** Can be below zero, for exams that take marks off for wrong answers. */
  score: number;
  max: number;
}

export interface TestRow {
  id: string;
  name: string;
  subjectId: string | null;
  subject: string | null;
  tone: SubjectTone;
  date: ISODate;
  taken: boolean;
  /** Null until the student adds it. Only a taken test has one. */
  result: TestResult | null;
}

/** What the add and edit form holds. */
export interface TestDraft {
  name: string;
  subjectId: string | null;
  /** A subject that isn't in the syllabus yet. It is added there, and used instead of `subjectId`. */
  newSubject?: string;
  date: ISODate;
}

export const TEST_NAME_MAX = 80;
export const SUBJECT_NAME_MAX = 80;
const MARKS_MAX = 99_999;

/** Tests still to take first, soonest at the top; then the taken ones, latest at the top. */
export function sortTests(rows: readonly TestRow[]): TestRow[] {
  return [...rows].sort((a, b) => {
    if (a.taken !== b.taken) return a.taken ? 1 : -1;
    const byDate = a.taken ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    return byDate || a.name.localeCompare(b.name);
  });
}

/** "Today", "Tomorrow", "In 5 days", or "Date passed" for one not marked as taken. */
export function testWhen(date: ISODate, today: ISODate): string {
  const days = daysBetween(today, date);
  if (days < 0) return "Date passed";
  if (days === 0) return "Today";
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

/** 72 of 100 as 72. */
export function testPercent({ score, max }: TestResult): number {
  return Math.round((score / max) * 100);
}

function isDate(d: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const at = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === d;
}

/** What is wrong with a test someone typed, or null. */
export function testProblem(test: TestDraft): string | null {
  const name = test.name.trim();
  if (!name) return "Name the test.";
  if (name.length > TEST_NAME_MAX) return `Keep the name under ${TEST_NAME_MAX} characters.`;
  if (!isDate(test.date)) return "Pick the test date.";
  if ((test.newSubject?.trim().length ?? 0) > SUBJECT_NAME_MAX) return `Keep the subject under ${SUBJECT_NAME_MAX} characters.`;
  return null;
}

/** What is wrong with a result, or null. */
export function resultProblem({ score, max }: TestResult): string | null {
  if (!Number.isFinite(score) || !Number.isFinite(max)) return "Enter the marks as numbers.";
  if (max <= 0) return "The total has to be more than 0.";
  if (max > MARKS_MAX || score < -MARKS_MAX) return `Keep the marks under ${MARKS_MAX + 1}.`;
  if (score > max) return "Your marks can\u2019t be more than the total.";
  return null;
}

/** Reads the two marks boxes. Both empty means the result isn't out yet. */
export function readResult(score: string, max: string): { result: TestResult | null } | { problem: string } {
  const [s, m] = [score.trim(), max.trim()];
  if (!s && !m) return { result: null };
  if (!s) return { problem: "Enter your marks, or clear the total." };
  if (!m) return { problem: "Enter the total marks." };
  // The database keeps two decimals.
  const result = { score: Math.round(Number(s) * 100) / 100, max: Math.round(Number(m) * 100) / 100 };
  const problem = resultProblem(result);
  return problem ? { problem } : { result };
}
