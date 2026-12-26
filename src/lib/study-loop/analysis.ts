import { count as countOf, type AimWords } from "@/lib/aim-words";
import { formatMinutes as inFull } from "@/lib/format";
import { addDays, daysBetween, localDate, localMinutes, weekdayShort, type ISODate } from "./dates";

/**
 * The Analysis page: where the focus of one day, week, month or year went. It adds up the same finished focus sessions
 * as the goal on Today, so the two always agree. Pure helpers; the data comes from server/analysis.ts.
 */
export const VIEWS = ["day", "week", "month", "year"] as const;
export type AnalysisView = (typeof VIEWS)[number];
export const VIEW_LABEL: Record<AnalysisView, string> = { day: "Day", week: "Week", month: "Month", year: "Year" };

/** First and last day of a period. */
export interface Period {
  from: ISODate;
  to: ISODate;
}

/** "2h 05m", and from 100 hours on without the minutes: nobody needs those in a year. */
export const formatMinutes = (minutes: number): string => inFull(minutes >= 6000 ? Math.floor(minutes / 60) * 60 : minutes);

const iso = (y: number, m: number, d: number): ISODate => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** The day, Monday-first week, month or year that `day` is in. */
export function periodOf(view: AnalysisView, day: ISODate): Period {
  const [y, m] = day.split("-").map(Number);
  if (view === "day") return { from: day, to: day };
  if (view === "week") {
    const from = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
    return { from, to: addDays(from, 6) };
  }
  return view === "month" ? { from: iso(y, m - 1, 1), to: iso(y, m, 0) } : { from: iso(y, 0, 1), to: iso(y, 11, 31) };
}
export const periodBefore = (view: AnalysisView, p: Period): Period => periodOf(view, addDays(p.from, -1));
export const periodAfter = (view: AnalysisView, p: Period): Period => periodOf(view, addDays(p.to, 1));
export const daysOf = (p: Period): ISODate[] => Array.from({ length: daysBetween(p.from, p.to) + 1 }, (_, i) => addDays(p.from, i));

export const analysisHref = (view: AnalysisView, day: ISODate, today: ISODate): string =>
  `/analysis?view=${view}${periodOf(view, day).from === periodOf(view, today).from ? "" : `&day=${day}`}`;

/** A day from the address: a real date that isn't in the future, or else today. */
export function dayFrom(raw: string | undefined, today: ISODate): ISODate {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  const at = new Date(`${raw}T00:00:00Z`);
  return Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== raw || raw > today || raw < "2000-01-01" ? today : raw;
}

const say = (d: ISODate, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const dayMonth = (d: ISODate) => say(d, { day: "numeric", month: "short" });

/** "Today", "Last week", "14 to 20 Dec", "December 2026". */
export function periodTitle(view: AnalysisView, p: Period, today: ISODate): string {
  const now = periodOf(view, today);
  const last = periodBefore(view, now);
  const year = p.from.slice(0, 4) === today.slice(0, 4) ? "" : ` ${p.from.slice(0, 4)}`;
  if (view === "day") return p.from === now.from ? "Today" : p.from === last.from ? "Yesterday" : `${weekdayShort(p.from)} ${dayMonth(p.from)}${year}`;
  if (view === "week") return p.from === now.from ? "This week" : p.from === last.from ? "Last week" : `${dayMonth(p.from)} to ${dayMonth(p.to)}${year}`;
  return view === "month" ? say(p.from, { month: "long", year: "numeric" }) : p.from.slice(0, 4);
}

// ----------------------------------------------------------------------------- focus by hour, day and month

export interface FocusSession {
  /** The day it counts for: the one it started on. */
  day: ISODate;
  startedAt: number;
  focusSeconds: number;
  /** Its subject, or the name of its slot. */
  about: string | null;
  /** When the focus happened, without its pauses. Left out: in one go from the start. */
  spans?: readonly { from: number; to: number }[];
}

/** Seconds of focus in each hour of the day, 0 to 23. */
export function secondsByHour(sessions: readonly FocusSession[], timeZone: string): number[] {
  const hours = Array<number>(24).fill(0);
  for (const s of sessions) {
    if (s.focusSeconds <= 0) continue;
    const known = (s.spans ?? []).filter((x) => x.to > x.from);
    const spans = known.length ? known : [{ from: s.startedAt, to: s.startedAt + s.focusSeconds * 1000 }];
    const length = spans.reduce((n, x) => n + x.to - x.from, 0);
    for (const span of spans) {
      for (let at = span.from; at < span.to; ) {
        const minutes = localMinutes(new Date(at), timeZone);
        const next = Math.min(span.to, (Math.floor(at / 60_000) + 60 - (minutes % 60)) * 60_000);
        // Past midnight it still counts for the day it started on, so it stays in that day's last hour.
        const hour = localDate(new Date(at), timeZone) > s.day ? 23 : Math.floor(minutes / 60);
        hours[hour] += (s.focusSeconds * (next - at)) / length;
        at = next;
      }
    }
  }
  return hours;
}

export interface Bar {
  key: string;
  /** Under the bar; empty where a label would crowd the others. */
  label: string;
  /** In full, for the tip and screen readers. */
  name: string;
  minutes: number;
  /** The day's goal was reached. Null where a bar isn't a day. */
  met: boolean | null;
  /** It hasn't come yet. */
  ahead: boolean;
  /** The day or month to open. */
  day: ISODate | null;
}

const hourName = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "AM" : "PM"}`;
const minutesOf = (seconds: number) => Math.floor(seconds / 60);

export function buildBars(input: {
  view: AnalysisView;
  period: Period;
  today: ISODate;
  timeZone: string;
  sessions: readonly FocusSession[];
  goalOf: (day: ISODate) => number;
}): Bar[] {
  const { view, period, today, timeZone, sessions, goalOf } = input;
  if (view === "day") {
    const hours = secondsByHour(sessions, timeZone);
    const used = hours.flatMap((s, h) => (s >= 30 ? [h] : []));
    // The waking day, stretched when there was focus outside it.
    const first = Math.min(6, ...used);
    const last = Math.max(22, ...used);
    return hours.slice(first, last + 1).map((s, i) => {
      const h = first + i;
      return { key: String(h), label: h % 4 === 0 ? hourName(h) : "", name: `${hourName(h)} to ${hourName(h + 1)}`, minutes: Math.round(s / 60), met: null, ahead: false, day: null };
    });
  }
  const seconds = new Map<string, number>();
  const part = view === "year" ? 7 : 10;
  for (const s of sessions) seconds.set(s.day.slice(0, part), (seconds.get(s.day.slice(0, part)) ?? 0) + s.focusSeconds);
  if (view === "year")
    return Array.from({ length: 12 }, (_, m) => {
      const day = iso(Number(period.from.slice(0, 4)), m, 1);
      return { key: day, label: say(day, { month: "short" }).slice(0, 3), name: say(day, { month: "long" }), minutes: minutesOf(seconds.get(day.slice(0, 7)) ?? 0), met: null, ahead: day > today, day };
    });
  return daysOf(period).map((day) => {
    const minutes = minutesOf(seconds.get(day) ?? 0);
    const n = Number(day.slice(8));
    return {
      key: day,
      label: view === "week" ? weekdayShort(day) : n === 1 || n % 5 === 0 ? String(n) : "",
      name: `${weekdayShort(day)} ${dayMonth(day)}`,
      minutes,
      met: goalOf(day) > 0 && minutes >= goalOf(day),
      ahead: day > today,
      day,
    };
  });
}

/** Round heights for the chart's lines, at most three, the top one at or above `max` minutes. */
export function chartLines(max: number): number[] {
  const step = [5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 600].find((s) => s * 3 >= max) ?? Math.ceil(max / 3 / 600) * 600;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) }, (_, i) => step * (i + 1));
}

// ----------------------------------------------------------------------------- subjects and time of day

export interface Share {
  name: string;
  minutes: number;
}
const TOP = 4;

/** What the focus went to, the most first. Past the first four the rest is one line. */
export function bySubject(sessions: readonly FocusSession[]): Share[] {
  const seconds = new Map<string, number>();
  for (const s of sessions) seconds.set(s.about ?? "Other focus", (seconds.get(s.about ?? "Other focus") ?? 0) + s.focusSeconds);
  const all = [...seconds].sort((a, b) => b[1] - a[1]);
  const shown = all.length > TOP + 1 ? all.slice(0, TOP) : all;
  const rest = all.slice(shown.length).reduce((n, [, s]) => n + s, 0);
  return [...shown, ...(rest ? [[`${all.length - TOP} more`, rest] as const] : [])].map(([name, s]) => ({ name, minutes: minutesOf(s) })).filter((s) => s.minutes > 0);
}

export type PartId = "morning" | "afternoon" | "evening" | "night";
export interface DayPart extends Share {
  id: PartId;
  hours: string;
}
const PARTS: { id: PartId; name: string; hours: string; from: number; to: number }[] = [
  { id: "morning", name: "Morning", hours: "5 AM to 12 PM", from: 5, to: 12 },
  { id: "afternoon", name: "Afternoon", hours: "12 to 5 PM", from: 12, to: 17 },
  { id: "evening", name: "Evening", hours: "5 to 9 PM", from: 17, to: 21 },
  { id: "night", name: "Night", hours: "9 PM to 5 AM", from: 21, to: 29 },
];
export function byPart(hours: readonly number[]): DayPart[] {
  return PARTS.map(({ id, name, hours: when, from, to }) => {
    let seconds = 0;
    for (let h = from; h < to; h++) seconds += hours[h % 24];
    return { id, name, hours: when, minutes: minutesOf(seconds) };
  });
}
/** The part of the day with clearly the most focus, once there is enough to tell. */
export function bestPart(parts: readonly DayPart[]): DayPart | null {
  const [a, b] = [...parts].sort((x, y) => y.minutes - x.minutes);
  return a.minutes >= 60 && a.minutes >= b.minutes * 1.2 ? a : null;
}

// ----------------------------------------------------------------------------- what to do next

/** A subject still being worked on, and the last day it had focus within the days that were read. */
export interface OpenSubject {
  name: string;
  since: ISODate;
  lastFocus: ISODate | null;
}
export interface NextStep {
  kind: "revision" | "subject" | "exam";
  title: string;
  detail: string;
  href: string;
  action: string;
}

/** A subject without focus this long is worth a mention. */
const QUIET_DAYS = 7;
/** How far back the last focus of each subject is looked up. */
export const QUIET_LOOK_BACK = 30;

const inDays = (n: number) => (n === 0 ? "is today" : n === 1 ? "is tomorrow" : `is in ${n} days`);

/** Up to three things worth doing now: revisions that are due, the subject left the longest, and the pace the exam asks for. */
export function nextSteps(input: {
  today: ISODate;
  words: AimWords;
  revisions: readonly { topic: string }[];
  subjects: readonly OpenSubject[];
  aim: { name: string; date: ISODate } | null;
  topicsLeft: number;
}): NextStep[] {
  const { today, words: w, revisions, subjects, aim, topicsLeft } = input;
  const steps: NextStep[] = [];
  if (revisions.length)
    steps.push({
      kind: "revision",
      title: `${revisions.length} ${revisions.length === 1 ? w.review.one : w.review.many} due`,
      detail: revisions.length === 1 ? revisions[0].topic : `Start with ${revisions[0].topic}`,
      href: "/revision",
      action: "Open",
    });
  // Longest without focus first; one that never had any counts from the day it was added.
  const quiet = subjects
    .map((s) => ({ ...s, days: daysBetween(s.lastFocus ?? s.since, today) }))
    .filter((s) => s.days >= QUIET_DAYS)
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name))[0];
  if (quiet)
    steps.push({
      kind: "subject",
      title: `Make time for ${quiet.name}`,
      detail: quiet.lastFocus ? `Last focus ${quiet.days} days ago` : quiet.days > QUIET_LOOK_BACK ? "No focus in the last month" : "No focus yet",
      href: "/today",
      action: "Plan",
    });
  if (aim && aim.date >= today) {
    const days = daysBetween(today, aim.date);
    const perWeek = Math.ceil((topicsLeft * 7) / Math.max(1, days));
    const pace = perWeek >= 7 ? `about ${Math.ceil(topicsLeft / Math.max(1, days))} a day` : `about ${perWeek} a week`;
    steps.push({
      kind: "exam",
      title: `${aim.name} ${inDays(days)}`,
      detail: topicsLeft ? `${countOf(topicsLeft, w.topic)} left${days > 1 ? `, ${pace}` : ""}` : `Every ${w.topic.one} is done`,
      href: "/syllabus",
      action: "Open",
    });
  }
  return steps;
}

// ----------------------------------------------------------------------------- the page's data and words

export interface Analysis {
  view: AnalysisView;
  day: ISODate;
  period: Period;
  today: ISODate;
  /** Today is in this period. */
  current: boolean;
  /** The first day with focus, or null for someone who has not focused yet. */
  first: ISODate | null;
  totalMinutes: number;
  /** Focus in the period before: all of it, and up to the same day of it (all of it for a period that is over). */
  before: { whole: number; same: number } | null;
  /** Over the days so far, from the first one with focus. */
  perDayMinutes: number;
  /** Today's or that day's goal, in the day view. */
  goalMinutes: number;
  goalDays: number;
  bars: Bar[];
  subjects: Share[];
  parts: DayPart[];
  slots: { done: number; planned: number };
  topicsDone: number;
  revisionsDone: number;
  next: NextStep[];
  words: AimWords;
}

const BEFORE: Record<AnalysisView, { more: string; same: string; whole: string }> = {
  day: { more: "than the day before", same: "than yesterday", whole: "Yesterday" },
  week: { more: "than the week before", same: "than the same days last week", whole: "Last week" },
  month: { more: "than the month before", same: "than the same days last month", whole: "Last month" },
  year: { more: "than the year before", same: "than the same days last year", whole: "Last year" },
};

/** How it compares with the period before: a gain is said as one, anything else is only the number to look at. */
export function comparison(a: Pick<Analysis, "view" | "current" | "before" | "totalMinutes">): { up: boolean; text: string } | null {
  if (!a.before || !a.before.whole) return null;
  const words = BEFORE[a.view];
  const more = a.totalMinutes - a.before.same;
  if (more > 0) return { up: true, text: `${formatMinutes(more)} more ${a.current ? words.same : words.more}` };
  return { up: false, text: `${a.current ? words.whole : `The ${a.view} before`}: ${formatMinutes(a.before.whole)}` };
}

const TIP: Record<PartId, string> = {
  morning: "Mornings are when you focus most.",
  afternoon: "Afternoons are when you focus most.",
  evening: "Evenings are when you focus most.",
  night: "Nights are when you focus most.",
};

/** The one thing Buddy points out, true for the numbers on the page. */
export function buddyNote(a: Analysis): { title: string; text: string } {
  if (!a.first) return { title: "A blank page!", text: "Finish your first focus slot and I\u2019ll draw it here." };
  if (!a.totalMinutes)
    return a.current
      ? { title: "Room for a first line", text: "Finish a slot and I\u2019ll add it to this page." }
      : { title: "A quiet page", text: "No focus here, and that\u2019s fine. Pages turn." };
  if (a.view === "day") {
    if (a.goalMinutes > 0 && a.totalMinutes >= a.goalMinutes) return { title: "Goal reached!", text: a.current ? "That\u2019s today\u2019s goal done. Now rest, you earned it." : "You reached your goal that day. I kept the page." };
    if (a.current) return { title: "It\u2019s adding up", text: `${formatMinutes(a.goalMinutes - a.totalMinutes)} to go for today\u2019s goal. One slot at a time.` };
    return { title: "It all counts", text: `${formatMinutes(a.totalMinutes)} of focus, safe in my pages.` };
  }
  const best = bestPart(a.parts);
  if (best) return { title: "Here\u2019s what I noticed", text: `${TIP[best.id]} Save your hardest ${a.words.topic.one} for then.` };
  if (a.goalDays > 0) return { title: "Here\u2019s what I noticed", text: `You reached your goal on ${a.goalDays} ${a.goalDays === 1 ? "day" : "days"}. Those pages have a bookmark.` };
  const top = a.subjects[0];
  return { title: "Here\u2019s what I noticed", text: top && a.subjects.length === 1 ? `All of it went to ${top.name}.` : top ? `${top.name} got the most of your focus: ${formatMinutes(top.minutes)}.` : "Every minute went in my pages." };
}
