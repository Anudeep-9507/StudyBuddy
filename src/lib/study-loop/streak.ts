import type { ISODate } from "./dates";
import type { StreakGoal } from "./streak-goal";

/**
 * The study streak, as the database works it out (my_streak() and private.sync_streak() in the streak_freezes
 * migration, which holds the same numbers). The app only shows it.
 */
/** Active study a day needs, in focus mode, study rooms or both. With the daily goal as the streak mode, the least it needs. */
export const STREAK_DAY_MINUTES = 30;
/** The least a daily goal can be, so that no streak mode takes less than 30 minutes a day. */
export const MIN_GOAL_MINUTES = STREAK_DAY_MINUTES;
export const MAX_FREEZES = 3;
/** Completed days in a row that earn a freeze. */
export const FREEZE_RUN = 5;

/** What a day needs to count: 30 minutes, which everyone starts with, or the daily goal. Changed in Settings, once a month at most. */
export type StreakMode = "minutes" | "goal";

/** "open" is today, not there yet; "none" is a day without a streak to keep. */
export type StreakDayStatus = "completed" | "frozen" | "missed" | "open" | "none";

export interface StreakDay {
  day: ISODate;
  status: StreakDayStatus;
  minutes: number;
  freezeEarned: boolean;
  /** Ended short of the daily goal, and counted all the same. Missing before the granted_streak migration. */
  granted?: boolean;
}

export interface Streak {
  streak: number;
  longest: number;
  /** All completed days. */
  totalDays: number;
  freezes: number;
  /** Completed days in a row towards the next freeze. */
  freezeProgress: number;
  today: ISODate;
  todaySeconds: number;
  todayDone: boolean;
  /** What today needs. This and the three below are missing before the streak_mode migration. */
  targetMinutes?: number;
  mode?: StreakMode;
  /** A mode that was set today and starts tomorrow. */
  nextMode?: StreakMode | null;
  /** Something was studied today, or is right now, in a study room or not. Missing before the goal_until_started migration. */
  begun?: boolean;
  /** When the mode can be changed again. Null when it can be now. */
  modeLockedUntil?: string | null;
  /** Study time is running. */
  counting: boolean;
  /** The focus timer is on, but they turned the automatic seat off and are in no room, so it doesn't count. This and the next are missing before the focus_rooms migration. */
  outside?: boolean;
  /** Starting the focus timer seats them in a study room. */
  autoRoom?: boolean;
  /** The latest streak goal, or null when none was ever set. Missing before the streak_goals migration. */
  goal?: StreakGoal | null;
  goalsReached?: number;
  /** The last seven, today last. */
  days: StreakDay[];
}

/** Today's study by now, in seconds, when `streak` was read at `readAt` (epoch ms). */
export function studiedToday(streak: Streak, readAt: number, now: number): number {
  return streak.todaySeconds + (streak.counting ? Math.max(0, Math.floor((now - readAt) / 1000)) : 0);
}

/** Focus is running that could still make today count, but doesn't because they aren't in a study room. */
export function isOutside(streak: Pick<Streak, "outside" | "todayDone"> | null | undefined): boolean {
  return !!streak?.outside && !streak.todayDone;
}

/** The minutes of study today needs. */
export function dayMinutes(streak: Pick<Streak, "targetMinutes">): number {
  return streak.targetMinutes ?? STREAK_DAY_MINUTES;
}

/** Today is started. With the daily goal as the streak mode, a new goal then starts tomorrow. */
export function dayBegun(streak: Pick<Streak, "begun" | "todaySeconds" | "counting">): boolean {
  return streak.begun ?? (streak.todaySeconds > 0 || streak.counting);
}

/** With the daily goal as the streak mode, today still needs the goal it was started with, and the new one starts tomorrow. */
export function goalWaits(streak: Pick<Streak, "mode" | "targetMinutes"> | null | undefined, goalMinutes: number): boolean {
  return streak?.mode === "goal" && dayMinutes(streak) !== goalMinutes;
}

/** Whole minutes still to study for today to count. Zero only once the database says it does. */
export function minutesToGo(streak: Streak, studied: number): number {
  return streak.todayDone ? 0 : Math.max(1, Math.ceil(dayMinutes(streak) - studied / 60));
}

const REFRESH_MS = 5 * 60_000;
/** So a day that is about to be completed isn't asked about every moment. */
const SOONEST_MS = 5000;

/** How long to wait before reading the streak again: five minutes, or less when today is about to be completed. */
export function nextRead(streak: Streak | null): number {
  if (!streak || streak.todayDone || !streak.counting) return REFRESH_MS;
  return Math.min(REFRESH_MS, Math.max(SOONEST_MS, (dayMinutes(streak) * 60 - streak.todaySeconds) * 1000 + 1000));
}

/** What stands between the student and the next freeze. */
export function freezeLine(streak: Pick<Streak, "freezes" | "freezeProgress">): string {
  if (streak.freezes >= MAX_FREEZES) return "You\u2019re holding as many as you can.";
  const left = FREEZE_RUN - streak.freezeProgress;
  return `${left} more ${left === 1 ? "day" : "days"} in a row ${left === 1 ? "earns" : "earn"} another.`;
}

/** The day before today, or before the days a freeze has just covered, when it was granted. When and why is the database's secret. */
export function justGranted(days: readonly StreakDay[]): StreakDay | null {
  const day = days.at(-2 - justFrozen(days));
  return day?.granted ? day : null;
}

/** How many days in a row before today a freeze has just covered. */
export function justFrozen(days: readonly StreakDay[]): number {
  let n = 0;
  for (const d of days.slice(0, -1).toReversed()) {
    if (d.status !== "frozen") break;
    n += 1;
  }
  return n;
}

/** The same date a month on, or that month's last day: how long a streak mode stays, as Postgres counts it. */
export function monthLater(day: ISODate): ISODate {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}
