import { daysBetween, type ISODate } from "@/lib/study-loop/dates";
import { AIM_KINDS, EXAM_NAME_MAX, examDay, examProblem, type AimKind } from "@/lib/study-loop/exam";
import { goalChoices } from "@/lib/study-loop/streak-goal";

/** What someone is here for. Only "exam" leads to exam questions, so the flow fits people who aren't students too. */
export { AIM_KINDS, type AimKind };

export interface OnboardingAnswers {
  name: string;
  aim: AimKind;
  /** The exam's name, or what done looks like. Empty when skipped. */
  target: string;
  /** The day it happens, when there is one. */
  by: ISODate | null;
  subjects: string[];
  /** Minutes on a typical day before StudyBuddy. */
  nowMinutes: number;
  goalMinutes: number;
  /** Days in a row to aim for first. */
  streakGoal: number;
}

export const NAME_MAX = 60;
export const TARGET_MAX = EXAM_NAME_MAX;
export const SUBJECT_MAX = 80;
export const SUBJECTS_MAX = 6;
/** How far ahead the last screen looks when there is no date. */
export const OPEN_ENDED_DAYS = 90;

export const NOW_MINUTES = [0, 30, 90, 210, 300] as const;
export const GOAL_MINUTES = [30, 60, 120, 240, 360] as const;
/** The first streak goals to choose from. */
export const STREAK_GOALS = goalChoices(0);
/** How long a new habit is kept up for, in days, when someone picks a length instead of a date. */
export const HABIT_DAYS = [21, 30, 66, 100] as const;

/** The goal one step up from what someone does now: enough to grow, small enough to keep. */
export function suggestedGoal(nowMinutes: number): number {
  return GOAL_MINUTES.find((g) => g > nowMinutes) ?? GOAL_MINUTES[GOAL_MINUTES.length - 1];
}

export interface Projection {
  days: number;
  /** Whole hours by the end when every day meets the goal. */
  goalHours: number;
  /** Whole hours by the end at today's pace. */
  nowHours: number;
  /** False when there is no date ahead, so it looks OPEN_ENDED_DAYS ahead instead. */
  dated: boolean;
}

/** What the goal adds up to, from the person's own answers only. */
export function project(a: Pick<OnboardingAnswers, "by" | "goalMinutes" | "nowMinutes">, today: ISODate): Projection {
  const left = a.by ? daysBetween(today, a.by) : 0;
  const days = left > 0 ? left : OPEN_ENDED_DAYS;
  return {
    days,
    goalHours: Math.round((days * a.goalMinutes) / 60),
    nowHours: Math.round((days * a.nowMinutes) / 60),
    dated: left > 0,
  };
}

/** "30 min", "1 hour", "3.5 hours". */
export function hoursText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} ${h === 1 ? "hour" : "hours"}`;
}

/** Trims, drops blanks and repeats (ignoring case), and keeps the first few. */
export function cleanSubjects(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const name = r.trim().slice(0, SUBJECT_MAX);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out.slice(0, SUBJECTS_MAX);
}

/** What is wrong with the date, or null. */
export function dateProblem(by: string | null, today: ISODate): string | null {
  if (!by) return null;
  // The exam form's own check, so both accept the same dates.
  const problem = examProblem({ kind: "exam", name: "x", date: by, startsOn: today }, today);
  return problem && "Pick a date that hasn\u2019t passed.";
}

/** What is wrong with a whole set of answers, or null. The server checks this before saving anything. */
export function answersProblem(a: OnboardingAnswers, today: ISODate): string | null {
  if (typeof a.name !== "string" || !a.name.trim()) return "Tell us what to call you.";
  if (a.name.trim().length > NAME_MAX) return `Keep your name under ${NAME_MAX} characters.`;
  if (!AIM_KINDS.includes(a.aim)) return "Pick what you\u2019re working towards.";
  if (typeof a.target !== "string" || a.target.trim().length > TARGET_MAX) return `Keep it under ${TARGET_MAX} characters.`;
  if (a.by !== null && typeof a.by !== "string") return "Pick a date that hasn\u2019t passed.";
  if (!Array.isArray(a.subjects) || a.subjects.some((s) => typeof s !== "string")) return "Check your subjects and try again.";
  if (!(NOW_MINUTES as readonly number[]).includes(a.nowMinutes)) return "Pick how much you study now.";
  if (!(GOAL_MINUTES as readonly number[]).includes(a.goalMinutes)) return "Pick a daily goal.";
  if (!STREAK_GOALS.includes(a.streakGoal)) return "Pick a streak goal.";
  return dateProblem(a.by, today);
}

/** The lines on Buddy's sketchpad, in the order they are asked. */
export const NOTE_IDS = ["name", "target", "by", "subjects", "now", "goal", "streak"] as const;
export type NoteId = (typeof NOTE_IDS)[number];
export type Notes = Partial<Record<NoteId, string>>;

export const NOTE_LABEL: Record<NoteId, string> = {
  name: "Name",
  target: "Going for",
  by: "By",
  subjects: "First up",
  now: "Now",
  goal: "Goal",
  streak: "Streak",
};

const AIM_NOTE: Record<AimKind, string> = {
  exam: "an exam",
  school: "school or college",
  skill: "a new skill",
  work: "a work project",
  habit: "a daily habit",
  other: "something big",
};

const clip = (s: string, max = 22) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}\u2026` : s);

/** What Buddy writes down for the answers so far. */
export function padNotes(a: Partial<OnboardingAnswers>, today: ISODate): Notes {
  const notes: Notes = {};
  if (a.name?.trim()) notes.name = clip(a.name.trim());
  if (a.target?.trim()) notes.target = clip(a.target.trim());
  else if (a.aim) notes.target = AIM_NOTE[a.aim];
  if (a.by && !dateProblem(a.by, today)) {
    const left = daysBetween(today, a.by);
    notes.by = `${examDay(a.by, today)}${left > 0 ? ` (${left} ${left === 1 ? "day" : "days"})` : ""}`;
  }
  if (a.subjects?.length) {
    const more = a.subjects.length - 2;
    notes.subjects = `${clip(a.subjects.slice(0, 2).join(", "), more > 0 ? 18 : 22)}${more > 0 ? ` +${more}` : ""}`;
  }
  if (a.nowMinutes !== undefined) notes.now = a.nowMinutes === 0 ? "just starting" : `${NOW_NOTE[a.nowMinutes] ?? hoursText(a.nowMinutes)} a day`;
  if (a.goalMinutes !== undefined) notes.goal = `${a.goalMinutes === GOAL_MINUTES[GOAL_MINUTES.length - 1] ? "6+ hours" : hoursText(a.goalMinutes)} a day!`;
  if (a.streakGoal !== undefined) notes.streak = `${a.streakGoal} days!`;
  return notes;
}

const NOW_NOTE: Record<number, string> = { 30: "under 1 hour", 90: "1 to 2 hours", 210: "3 to 4 hours", 300: "5+ hours" };

/** One pencil stroke: rubs out what no longer matches, then writes the next letter. */
export function nextStroke(shown: string, target: string): string {
  if (target.startsWith(shown)) return target.slice(0, shown.length + 1);
  return shown.slice(0, -1);
}
