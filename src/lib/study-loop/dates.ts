/**
 * Calendar dates for the study loop. "Today" is always the student's local date in their profile time zone,
 * written as an ISO date string ("2026-12-19"), the same shape Postgres returns for a `date` column.
 */
export type ISODate = string;

const partsCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    partsCache.set(timeZone, f);
  }
  return f;
}

function zonedParts(at: Date, timeZone: string) {
  const p: Record<string, string> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(at)) p[type] = value;
  return p;
}

/** The calendar date at `at` in `timeZone`. */
export function localDate(at: Date, timeZone: string): ISODate {
  const p = zonedParts(at, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutes since local midnight at `at` in `timeZone`. */
export function localMinutes(at: Date, timeZone: string): number {
  const p = zonedParts(at, timeZone);
  return Number(p.hour) * 60 + Number(p.minute);
}

/** The time at `at` in `timeZone`, to the minute, as "14:05". */
export function localTime(at: Date, timeZone: string): string {
  const p = zonedParts(at, timeZone);
  return `${p.hour}:${p.minute}`;
}

function toUTC(d: ISODate): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function addDays(d: ISODate, days: number): ISODate {
  return new Date(toUTC(d) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to) - toUTC(from)) / 86_400_000);
}

/** "Sat", for a date. */
export function weekdayShort(d: ISODate): string {
  return new Date(toUTC(d)).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}

/** "Saturday, 19 December", the Today eyebrow. */
export function longDate(d: ISODate): string {
  const date = new Date(toUTC(d));
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
  const dayMonth = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  return `${weekday}, ${dayMonth}`;
}

export type Period = "AM" | "PM";

/** A time on the 12-hour clock: 12 AM is midnight, 12 PM is noon. */
export interface ClockTime {
  hour: number;
  minute: number;
  period: Period;
}

/** "14:05" or a Postgres `time` as 2:05 PM; null when there is no time. */
export function to12Hour(t: string | null | undefined): ClockTime | null {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return { hour: h % 12 || 12, minute: m, period: h < 12 ? "AM" : "PM" };
}

/** "2:05 PM", how every time is written for the student, from "14:05" or a Postgres `time`. */
export function shortTime(t: string): string {
  const { hour, minute, period } = to12Hour(t)!;
  return `${hour}:${String(minute).padStart(2, "0")} ${period}`;
}

/** The time at `at` in `timeZone` (the browser's own when left out), as "2:05 PM". */
export function clockTime(at: Date, timeZone?: string): string {
  return shortTime(localTime(at, timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone));
}

/** 2:05 PM as "14:05". */
export function from12Hour({ hour, minute, period }: ClockTime): string {
  const h = (hour % 12) + (period === "PM" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * A time as someone types it: "7", "7:35", "735", "7:35 pm" or "19:30". What was not typed comes back as null, and
 * hours outside 1 to 12 settle AM or PM. Null when it isn't a time.
 */
export function parseTypedTime(text: string): { hour: number; minute: number | null; period: Period | null } | null {
  const m = /^\s*(\d{1,2})(?:[:.]?(\d{2}))?\s*(?:([ap])\.?m?\.?)?\s*$/i.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : null;
  if (h > 23 || (minute ?? 0) > 59) return null;
  const typed: Period | null = m[3] ? (m[3].toLowerCase() === "a" ? "AM" : "PM") : null;
  const period = h > 12 ? "PM" : h === 0 ? "AM" : typed;
  return typed && typed !== period ? null : { hour: h % 12 || 12, minute, period };
}

/** Minutes since midnight from a Postgres `time`. */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** "today", "tomorrow" or "on Tue 22 Dec", for Toast copy about a due date. */
export function relativeDay(d: ISODate, today: ISODate): string {
  const n = daysBetween(today, d);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  const date = new Date(toUTC(d));
  const dayMonth = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `on ${weekdayShort(d)} ${dayMonth}`;
}
