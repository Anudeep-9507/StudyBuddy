import type { ISODate } from "./dates";

/**
 * The revision calendar (Calendar screen): one entry per revision round, placed on the day it is due or, once
 * revised, on the day it was revised. Pure helpers for the month grid and labels; the data comes from
 * server/calendar.ts.
 */
export interface CalendarEntry {
  id: string;
  topicId: string;
  topic: string;
  subjectId: string | null;
  subject: string | null;
  round: number;
  totalRounds: number;
  /** Due date for an open round, the revision day for a done one. */
  date: ISODate;
  done: boolean;
}

export type EntryTone = "done" | "due" | "upcoming";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "2026-12" for a date. */
export function monthOf(d: ISODate): string {
  return d.slice(0, 7);
}

/** Moves a "YYYY-MM" month by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** "December 2026". */
export function monthTitle(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Monday-first grid cells for a month: null pads the first and last weeks. */
export function monthCells(month: string): (ISODate | null)[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const total = Math.ceil((offset + days) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const day = i - offset + 1;
    return day < 1 || day > days ? null : `${month}-${String(day).padStart(2, "0")}`;
  });
}

/** "Sunday, Dec 20". */
export function dayTitle(d: ISODate): string {
  const [y, m, day] = d.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${WEEKDAYS[wd]}, ${MONTHS[m - 1].slice(0, 3)} ${day}`;
}

/** "Dec 20". */
export function shortDay(d: ISODate): string {
  const [, m, day] = d.split("-").map(Number);
  return `${MONTHS[m - 1].slice(0, 3)} ${day}`;
}

/** Revised rounds are green, open rounds due today or earlier are amber, later ones blue. */
export function entryTone(e: Pick<CalendarEntry, "done" | "date">, today: ISODate): EntryTone {
  if (e.done) return "done";
  return e.date <= today ? "due" : "upcoming";
}

/** "Rep 2 · Day 3": the round and its offset on the student's revision ladder. */
export function repLabel(round: number, ladder: readonly number[]): string {
  const offset = ladder[round - 1];
  return offset ? `Rep ${round} \u00b7 Day ${offset}` : `Rep ${round}`;
}

/** "Day 1, 3, 7, 14, 30". */
export function ladderLabel(ladder: readonly number[]): string {
  return `Day ${ladder.join(", ")}`;
}
