import { addDays, type ISODate } from "./dates";
import type { Streak } from "./streak";

/**
 * The streak goal: how many days the student wants to take the streak to. They pick one in the welcome screens, and
 * the next one each time it is reached (streak_goals migration). A streak that ends keeps the goal.
 */
export interface StreakGoal {
  id: number;
  days: number;
  /** The day that reached it. Null while it is being worked on. */
  reachedOn: ISODate | null;
}

const LADDER = [7, 14, 30, 50, 75, 100, 150, 200, 250, 300, 365, 500, 750, 1000];
export const GOAL_CHOICES = 4;
/** A goal closer than this would be over before it began. */
const CLOSEST = 3;

/** The next goals to choose from with a streak of `days`, nearest first. */
export function goalChoices(days: number): number[] {
  const next = LADDER.filter((g) => g >= days + CLOSEST).slice(0, GOAL_CHOICES);
  // Past the end of the ladder it goes on by 250.
  let last = next.at(-1) ?? Math.floor((days + CLOSEST) / 250) * 250;
  while (next.length < GOAL_CHOICES) {
    last += 250;
    next.push(last);
  }
  return next;
}

/** Whether Buddy should ask: none was ever set, or the last one is reached. False when the database can't tell. */
export function needsGoal(s: Pick<Streak, "goal">): boolean {
  return s.goal === null || !!s.goal?.reachedOn;
}

/** The goal being worked on. */
export function currentGoal(s: Pick<Streak, "goal">): StreakGoal | null {
  return s.goal && !s.goal.reachedOn ? s.goal : null;
}

/** The first day `goal` can be reached, studying every day. */
export function goalDay(goal: number, s: Pick<Streak, "streak" | "todayDone" | "today">): ISODate {
  return addDays(s.today, goal - s.streak - (s.todayDone ? 0 : 1));
}

const FEEL: Record<number, string> = { 7: "A good start", 14: "A real habit", 30: "Seriously strong", 50: "Unstoppable", 75: "On fire", 100: "Three digits!", 365: "A whole year" };
/** What a goal of `days` feels like, in a word or two. */
export const goalFeel = (days: number): string => FEEL[days] ?? "Legendary";
