import { daysBetween, weekdayShort, type ISODate } from "./dates";
import type { AgendaEntry } from "./today";

/** How many days ahead Today's Schedule opens. The daily routine can be laid no further than a month out. */
export const PLAN_REACH = 30;

/** A month of the schedule: the days that have slots. */
export interface PlanMonth {
  days: { date: ISODate; agenda: AgendaEntry[] }[];
  /** The last day with slots before this month, or null when there is none. */
  before: ISODate | null;
}

/** Further away than this, a date says its year. */
const YEAR_AWAY = 180;

/** "Tue 22 Dec", with the year when it is far away. */
export function dateText(date: ISODate, today: ISODate): string {
  const dayMonth = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${weekdayShort(date)} ${dayMonth}${Math.abs(daysBetween(today, date)) > YEAR_AWAY ? ` ${date.slice(0, 4)}` : ""}`;
}

/** "Yesterday", "Today", "Tomorrow", "Tue 22" in the week ahead, or "Tue 22 Dec". */
export function dayLabel(date: ISODate, today: ISODate): string {
  const n = daysBetween(today, date);
  if (n >= -1 && n <= 1) return ["Yesterday", "Today", "Tomorrow"][n + 1];
  return n > 0 && n < 7 ? `${weekdayShort(date)} ${Number(date.slice(8))}` : dateText(date, today);
}

/** The day inside a sentence: "yesterday", "today", "tomorrow" or "on Tue 22 Dec". */
export function onDay(date: ISODate, today: ISODate): string {
  return Math.abs(daysBetween(today, date)) <= 1 ? dayLabel(date, today).toLowerCase() : `on ${dateText(date, today)}`;
}

/** "4 slots and 1 break". */
export function slotsText(agenda: readonly Pick<AgendaEntry, "kind">[]): string {
  const breaks = agenda.filter((a) => a.kind === "break").length;
  const slots = agenda.length - breaks;
  const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
  return [(slots > 0 || !breaks) && count(slots, "slot"), breaks > 0 && count(breaks, "break")].filter(Boolean).join(" and ");
}

/**
 * The day whose schedule is offered first when copying to `to`: the last planned one before it, or else the first one
 * after. `planned` is every day known to have slots, `before` the last one earlier than those.
 */
export function copySource(planned: readonly ISODate[], before: ISODate | null, to: ISODate): ISODate | null {
  const days = [...planned].sort();
  return days.findLast((d) => d < to) ?? before ?? days.find((d) => d > to) ?? null;
}
