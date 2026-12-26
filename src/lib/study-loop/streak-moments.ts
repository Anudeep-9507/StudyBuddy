import type { ISODate } from "./dates";
import { justFrozen, justGranted, type Streak } from "./streak";
import { needsGoal } from "./streak-goal";

/**
 * When Buddy makes a moment of the streak: a day gained, a day granted or a freeze used while the student was away, and a streak goal to
 * pick, first or next. Each is shown once per device, so what this device has seen is kept here, per account. The
 * streak and its goal stay the database's.
 */
export type MomentKind = "granted" | "frozen" | "gained" | "goal";

export interface Noted {
  /** The last day this device saw still short of the study it needed. */
  open: ISODate | null;
  /** A day completed since then that hasn't been celebrated. */
  due: ISODate | null;
  /** The last day celebrated. */
  gained: ISODate | null;
  /** The last frozen day the student was told about. */
  freeze: ISODate | null;
  /** The last granted day the student was told about. */
  granted: ISODate | null;
  /** The last day the student was asked for a goal. Without an answer Buddy asks again the next day. */
  asked: ISODate | null;
  /** The last reached goal celebrated. */
  goal: number | null;
}
export const NOTHING_NOTED: Noted = { open: null, due: null, gained: null, freeze: null, granted: null, asked: null, goal: null };

/** What a new reading adds. A day this device never saw unfinished was gained, and celebrated, on another one. */
export function noteStreak(s: Streak, was: Noted): Noted {
  const yesterday = s.days.at(-2);
  let { open, due } = was;
  // Yesterday's can still be owed: finished just before midnight, with the timer running on.
  if (due !== s.today && due !== yesterday?.day) due = null;
  for (const [day, done] of [[yesterday?.day, yesterday?.status === "completed" && !yesterday.granted], [s.today, s.todayDone]] as const)
    if (day && done && open === day && was.gained !== day) due = day;
  if (!s.todayDone) open = s.today;
  return { ...was, open, due };
}

const lastFrozen = (s: Streak): ISODate | null => (justFrozen(s.days) ? (s.days.at(-2)?.day ?? null) : null);

/** What to show now, if anything, in the order it happened. A granted day and a freeze are why there is still a streak to add to. */
export function nextMoment(s: Streak, noted: Noted): MomentKind | null {
  const granted = justGranted(s.days);
  if (granted && s.streak && granted.day !== noted.granted) return "granted";
  const frozen = lastFrozen(s);
  if (frozen && frozen !== noted.freeze) return "frozen";
  if (noted.due) return "gained";
  return goalReached(s, noted) || asksGoal(s, noted) ? "goal" : null;
}

/** A goal was reached and this device hasn't celebrated it. */
export const goalReached = (s: Streak, noted: Noted): boolean => !!s.goal?.reachedOn && s.goal.id !== noted.goal;
/** Buddy should ask for a goal: at once after one is reached, otherwise once a day. */
export const asksGoal = (s: Streak, noted: Noted): boolean => needsGoal(s) && (goalReached(s, noted) || noted.asked !== s.today);

export const markAsked = (s: Streak, noted: Noted): Noted => ({ ...noted, asked: s.today });
export const markGoalReached = (s: Streak, noted: Noted): Noted => ({ ...noted, goal: s.goal?.id ?? null });

export function markShown(kind: MomentKind, s: Streak, noted: Noted): Noted {
  if (kind === "granted") return { ...noted, granted: justGranted(s.days)?.day ?? null };
  if (kind === "frozen") return { ...noted, freeze: lastFrozen(s) };
  // The goal is marked scene by scene (markAsked, markGoalReached): it also follows a day gained.
  return kind === "gained" ? { ...noted, gained: noted.due, due: null } : noted;
}

const MILESTONES: Record<number, string> = {
  1: "Day one! Look, it\u2019s lit!",
  2: "Two in a row. It likes you!",
  3: "Three days! This is a habit now.",
  7: "A whole week! Look at us!",
  14: "Two weeks! My pages are glowing.",
  30: "A whole month! I need a bigger candle.",
  50: "Fifty days! I\u2019m telling every book I know.",
  100: "One hundred days! You\u2019re a legend.",
  365: "A whole year! I might cry on my pages.",
};
/** Every eleven days, so a line and a weekday don't stick together. {name} is left out when there is none to use. */
const DAILY = [
  "Another day, another spark!",
  "You did that{name}. All you!",
  "Look at that flame go!",
  "You showed up again. I love that.",
  "Whoa{name}, feel that heat!",
  "Warm and toasty. Nice work!",
  "Nobody can take today from you.",
  "That\u2019s how big goals happen.",
  "I knew you\u2019d do it{name}!",
  "My pages are glowing!",
  "Today, you beat \u201clater\u201d.",
];

/** What to call them in a line: the first name, unless it is too long for his bubble. */
export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return first && first.length <= 12 ? first : null;
}

/** Buddy's line for reaching `days`. */
export const gainedLine = (days: number, name: string | null = null): string => MILESTONES[days] ?? DAILY[days % DAILY.length].replace("{name}", name ? `, ${name}` : "");

const ROUND: Record<number, string> = { 7: "One full week", 14: "Two full weeks", 21: "Three full weeks", 30: "One whole month", 50: "50 days in a row", 100: "100 days in a row", 200: "200 days in a row", 365: "One whole year" };
/** What makes today more than a day, if anything: the first one ever, a round number, or the longest streak yet. */
export function gainedBadge(s: Pick<Streak, "streak" | "longest" | "totalDays">): string | null {
  if (s.totalDays === 1) return "Your first study day";
  return ROUND[s.streak] ?? (s.streak > 1 && s.streak === s.longest && s.totalDays > s.streak ? "Your longest streak yet" : null);
}

const GOAL_REACHED: Record<number, string> = {
  7: "You said a week. You did it!",
  14: "Two weeks! I knew you could.",
  30: "A month! This cup is heavy.",
  100: "I need a bigger shelf!",
  365: "A year! I\u2019ll write a book.",
};
/** Buddy's line with the trophy. */
export const goalReachedLine = (days: number): string => GOAL_REACHED[days] ?? "You said it, you did it!";

/** What he makes of each choice, nearest first, while they are still choosing. */
export const GOAL_PICK_LINES = ["Nice and close. I like it!", "Ooh, that\u2019s a proper habit.", "Big one! I\u2019ll pack snacks.", "Whoa! You mean it, don\u2019t you?"];
