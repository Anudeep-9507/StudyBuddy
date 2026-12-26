import { addDays, daysBetween, relativeDay, type ISODate } from "./dates";
import { sortItems } from "./today";

/**
 * The daily goal's snapshot: what one day came to, shown once it is over. A day that reached its goal gets it right
 * then, with a celebration; a day that didn't gets a calm one the next time the app is opened on a later day. What this
 * device has shown is kept here (DayNoted); the days themselves are the database's.
 */

/** A study slot that wasn't done. */
export interface LeftSlot {
  id: string;
  title: string;
  startTime: string | null;
  minutes: number | null;
}

export interface GoalDay {
  day: ISODate;
  goalMinutes: number;
  /** Focus logged by finished sessions. The timer that is still running isn't in it. */
  doneMinutes: number;
  /** What the focus went to, the most first. */
  subjects: { name: string; minutes: number }[];
  /** Study slots, without breaks and skipped ones. */
  slots: number;
  slotsDone: number;
  /** Those still open, in the day's order. For a day that is over, without the ones already planned again today. */
  left: LeftSlot[];
  /** A session that counts for this day is still open. */
  running: boolean;
}

export interface GoalDays {
  timeZone: string;
  today: GoalDay;
  /** The last day worth looking back on, or null. */
  last: GoalDay | null;
  /** Tomorrow's study slots. */
  tomorrow: LeftSlot[];
  revisionsDue: number;
}

/** How far back an unfinished day is still worth a look. */
export const LOOK_BACK_DAYS = 7;

export interface SessionRow {
  day: ISODate;
  focusSeconds: number;
  ended: boolean;
  /** Its subject, or the name of its slot. */
  about: string | null;
  /** A break slot's session: it is no study. */
  isBreak?: boolean;
}
export interface SlotRow {
  id: string;
  day: ISODate;
  kind: string;
  title: string;
  startTime: string | null;
  minutes: number | null;
  status: string;
  position: number;
  subjectId: string | null;
  topicId: string | null;
}

const minutesOf = (seconds: number) => Math.floor(seconds / 60);
/** The same work, whenever it is planned for. */
const work = (s: SlotRow) => JSON.stringify([s.title, s.subjectId, s.topicId]);
const isStudy = (s: SlotRow) => s.kind !== "break" && s.status !== "skipped";

export function buildGoalDay(day: ISODate, goalMinutes: number, sessions: readonly SessionRow[], slots: readonly SlotRow[], plannedAgain: ReadonlySet<string> = new Set()): GoalDay {
  const own = sessions.filter((s) => s.day === day && !s.isBreak);
  const seconds = new Map<string, number>();
  for (const s of own) if (s.focusSeconds > 0) seconds.set(s.about ?? "Other focus", (seconds.get(s.about ?? "Other focus") ?? 0) + s.focusSeconds);
  const study = slots.filter((s) => s.day === day && isStudy(s));
  return {
    day,
    goalMinutes,
    doneMinutes: minutesOf(own.reduce((n, s) => n + s.focusSeconds, 0)),
    subjects: [...seconds]
      .map(([name, s]) => ({ name, minutes: minutesOf(s) }))
      .filter((s) => s.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes),
    slots: study.length,
    slotsDone: study.filter((s) => s.status === "done").length,
    left: study
      .filter((s) => s.status === "planned" && !plannedAgain.has(work(s)))
      .sort(sortItems)
      .map(({ id, title, startTime, minutes }) => ({ id, title, startTime, minutes })),
    running: own.some((s) => !s.ended),
  };
}

export function buildGoalDays(input: {
  timeZone: string;
  today: ISODate;
  /** The goal of a day; the account's when the day has none of its own. */
  goalOf: (day: ISODate) => number;
  sessions: readonly SessionRow[];
  slots: readonly SlotRow[];
  revisionsDue: number;
}): GoalDays {
  const { timeZone, today, goalOf, sessions, slots, revisionsDue } = input;
  const again = new Set(slots.filter((s) => s.day === today && s.kind !== "break").map(work));
  const at = (day: ISODate) => buildGoalDay(day, goalOf(day), sessions, slots, day < today ? again : undefined);
  const past = Array.from({ length: LOOK_BACK_DAYS }, (_, i) => at(addDays(today, -1 - i)));
  return {
    timeZone,
    today: at(today),
    // Yesterday when anything was done or planned on it, otherwise the last day with focus.
    last: past[0].slots || past[0].doneMinutes || past[0].running ? past[0] : (past.find((d) => d.doneMinutes > 0) ?? null),
    tomorrow: at(addDays(today, 1)).left,
    revisionsDue,
  };
}

export const goalMet = (d: Pick<GoalDay, "goalMinutes" | "doneMinutes">): boolean => d.goalMinutes > 0 && d.doneMinutes >= d.goalMinutes;
/** The day has begun: some focus is logged, or the timer is on a study slot. */
export const dayStarted = (d: Pick<GoalDay, "doneMinutes" | "running">): boolean => d.doneMinutes > 0 || d.running;

// ----------------------------------------------------------------------------- when it is shown

/** Overdoing it: a quarter of the goal on top, but never less than 15 minutes or more than an hour. */
export const overFrom = (goalMinutes: number): number => goalMinutes + Math.min(60, Math.max(15, Math.ceil(goalMinutes / 4)));
export const wentOver = (d: GoalDay): boolean => goalMet(d) && d.doneMinutes >= overFrom(d.goalMinutes);

export interface DayNoted {
  /** The last day this device saw still short of its goal. */
  open: ISODate | null;
  /** An earlier day it saw unfinished that did reach its goal, for when the app was closed before the celebration. */
  owed: ISODate | null;
  /** The last day it showed the snapshot of. */
  shown: ISODate | null;
  /** The last day it showed as one that went well past its goal. */
  over: ISODate | null;
}
export const NO_DAY_NOTED: DayNoted = { open: null, owed: null, shown: null, over: null };

export function noteDay(d: GoalDays, was: DayNoted): DayNoted {
  const owed = d.last && goalMet(d.last) && was.open === d.last.day ? d.last.day : was.owed;
  return { ...was, owed, open: goalMet(d.today) ? was.open : d.today.day };
}

/**
 * The day to show now, or null. A goal reached on another device was celebrated there, so this one has to have seen
 * the day unfinished. A day shown when it reached its goal comes back once more if it then goes well past it. An
 * unfinished day is looked back on before the new one starts: after that it is old news.
 */
export function dueDay(d: GoalDays, noted: DayNoted): GoalDay | null {
  const unseen = (x: GoalDay) => !noted.shown || x.day > noted.shown;
  const more = (x: GoalDay) => wentOver(x) && noted.shown === x.day && noted.over !== x.day;
  if (more(d.today)) return d.today;
  if (goalMet(d.today)) return noted.open === d.today.day && unseen(d.today) ? d.today : null;
  if (d.last && more(d.last)) return d.last;
  if (!d.last || !unseen(d.last) || d.last.running) return null;
  if (goalMet(d.last)) return noted.owed === d.last.day ? d.last : null;
  return dayStarted(d.today) ? null : d.last;
}

export const markDay = (d: GoalDay, noted: DayNoted): DayNoted => ({
  ...noted,
  shown: noted.shown && noted.shown > d.day ? noted.shown : d.day,
  over: wentOver(d) ? d.day : noted.over,
});

// ----------------------------------------------------------------------------- words

/** "Today", "Yesterday" or "Monday", for the start of a line. */
export function dayName(day: ISODate, today: ISODate): string {
  const ago = daysBetween(day, today);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}
/** "Fri 25 Dec", under the photo. */
export const photoDate = (day: ISODate): string => relativeDay(day, addDays(day, -7)).replace(/^on /, "");

const DONE = ["This one\u2019s for the album!", "Look what you did today!", "I\u2019m framing this one.", "Goal done. I\u2019m so proud!", "Got it! What a day."];
const OVER = ["You flew right past it!", "Look at you go!", "This calls for a cape!", "Above and beyond!", "That\u2019s a hero\u2019s day!"];
const MISSED = ["That time still counts.", "Every minute went in my pages.", "Good start. We go again today.", "I kept all of it for you."];
const NOTHING = ["Some days are like that.", "New day, new page.", "I saved your place."];
const pick = (lines: readonly string[], day: ISODate) => lines[Number(day.slice(8)) % lines.length];
/** Buddy's line for the day. */
export const dayLine = (d: GoalDay): string => pick(wentOver(d) ? OVER : goalMet(d) ? DONE : d.doneMinutes ? MISSED : NOTHING, d.day);
