import { addDays, type ISODate } from "@/lib/study-loop/dates";

/**
 * Buddy's sharing reminders: when he may bring one up, and which. They are rare on purpose: days between
 * any two, longer rests for each kind, and fewer when they lead to nothing. Pure rules; components/share/ShareReminders.tsx
 * shows them, and this device keeps what was shown (ReminderLog).
 */
export const REMINDERS = ["keep", "stats", "mate", "tell"] as const;
/** keep: bookmark or install the site. stats: show the week to friends. mate: invite someone to study with. tell: pass StudyBuddy on. */
export type ReminderKind = (typeof REMINDERS)[number];

/** Days between two reminders, whichever they are. Twice as long once the last two led to nothing. */
export const GAP_DAYS = 2;

/** What became of one: let go without an answer, "Not now", opened without sharing, or acted on. */
type Outcome = "passed" | "no" | "opened" | "done";
/** Days before a kind comes again, by what became of it (Anudeep, 27 Dec 2026). Opening it shows interest, so that is the shortest. */
export const REST_DAYS: Record<Exclude<Outcome, "done">, number> = { passed: 14, no: 30, opened: 7 };
/** The same once it was acted on. A week is shared weekly; a site is bookmarked once. */
export const DONE_DAYS: Record<ReminderKind, number> = { keep: Infinity, stats: 7, mate: 14, tell: 21 };

interface KindLog {
  /** The last day it was shown. */
  on: ISODate;
  /** Which of its lines he said then. */
  line: number;
  last: Outcome;
  /** The day of that. */
  at: ISODate;
}
export interface ReminderLog {
  /** Days the app was opened on, and the last of them. */
  visits: number;
  lastVisit: ISODate | null;
  kinds: Partial<Record<ReminderKind, KindLog>>;
  /** Reminders shown so far, which decides how the next one looks. */
  shown: number;
  /** Reminders in a row that led to nothing. */
  passed: number;
  /** They said they bookmarked the site, and haven't confirmed that it worked. */
  claimed: boolean;
  /** Waits in the bell for the rest of its day. */
  bell: { kind: ReminderKind; day: ISODate } | null;
}
export const NOTHING_REMINDED: ReminderLog = { visits: 0, lastVisit: null, kinds: {}, shown: 0, passed: 0, claimed: false, bell: null };

/** What the student has done lately. Null until it was read. */
export interface ReminderFacts {
  weekMinutes: number;
  /** Days with focus this week, and in the last two months. */
  weekDays: number;
  focusDays: number;
}

const entry = (log: ReminderLog, kind: ReminderKind): KindLog => ({ on: "", line: -1, last: "passed", at: "", ...log.kinds[kind] });

export const noteVisit = (log: ReminderLog, today: ISODate): ReminderLog => (log.lastVisit === today ? log : { ...log, visits: log.visits + 1, lastVisit: today });

/** Whether any reminder may come today. Never on someone's first day here. */
export function mayRemind(log: ReminderLog, today: ISODate): boolean {
  if (log.visits < 2) return false;
  const last = REMINDERS.map((k) => entry(log, k).on).sort().at(-1)!;
  return !last || addDays(last, log.passed >= 2 ? GAP_DAYS * 2 : GAP_DAYS) <= today;
}

function rested(log: ReminderLog, kind: ReminderKind, today: ISODate): boolean {
  const { last, at } = entry(log, kind);
  const rest = last === "done" ? DONE_DAYS[kind] : REST_DAYS[last];
  return !at || (rest !== Infinity && addDays(at, rest) <= today);
}

/** Each kind only when it makes sense to them: nobody without focus is asked to show it. */
const FITS: Record<ReminderKind, (f: ReminderFacts) => boolean> = {
  keep: () => true,
  stats: (f) => f.weekDays >= 3 && f.weekMinutes >= 60,
  mate: (f) => f.focusDays >= 3,
  tell: (f) => f.focusDays >= 7,
};

/**
 * The reminder to show, or null. The one that hasn't come for the longest goes first. `installed`: the site was opened
 * from its own icon. `studied`: some focus is done today; except for the bookmark, they come after study, never before.
 */
export function pickReminder(log: ReminderLog, today: ISODate, facts: ReminderFacts, { installed, studied }: { installed: boolean; studied: boolean }): ReminderKind | null {
  if (!mayRemind(log, today)) return null;
  const fit = REMINDERS.filter((k) => rested(log, k, today) && FITS[k](facts) && (k === "keep" ? !installed : studied));
  return fit.sort((a, b) => entry(log, a).on.localeCompare(entry(log, b).on))[0] ?? null;
}

const patch = (log: ReminderLog, kind: ReminderKind, change: Partial<KindLog>): ReminderLog => ({ ...log, kinds: { ...log.kinds, [kind]: { ...entry(log, kind), ...change } } });

/** It is on screen, and in the bell until the day is over. It counts as passed over until it is answered. */
export function markReminded(log: ReminderLog, kind: ReminderKind, today: ISODate, line = 0): ReminderLog {
  return { ...patch(log, kind, { on: today, line, last: "passed", at: today }), shown: log.shown + 1, passed: log.passed + 1, bell: { kind, day: today } };
}
/** "Not now". */
export const markTurnedDown = (log: ReminderLog, kind: ReminderKind, today: ISODate): ReminderLog => ({ ...patch(log, kind, { last: "no", at: today }), bell: null });
export const markOpened = (log: ReminderLog, kind: ReminderKind, today: ISODate): ReminderLog => ({ ...patch(log, kind, { last: "opened", at: today }), passed: 0, bell: null });
/** They say they bookmarked it. Until they have seen that it worked, it is only asked about, not over. */
export const markClaimed = (log: ReminderLog): ReminderLog => ({ ...log, claimed: true });
/** They shared, copied, saved, or saw their bookmark, however they got there. */
export const markActed = (log: ReminderLog, kind: ReminderKind, today: ISODate): ReminderLog => ({
  ...patch(log, kind, { last: "done", at: today }),
  passed: 0,
  claimed: kind === "keep" ? false : log.claimed,
  bell: log.bell?.kind === kind ? null : log.bell,
});

/** Buddy's bubble, a small card in the corner, or a window in the middle: they take turns, so none of them wears out. */
export const LOOKS = ["bubble", "card", "window"] as const;
export type ReminderLook = (typeof LOOKS)[number];
/** Someone who hid Buddy or took his voice away only gets the card. */
export const lookOf = (log: ReminderLog, buddyTalks: boolean): ReminderLook => (buddyTalks ? LOOKS[log.shown % LOOKS.length] : "card");

/** One of `count` lines at random (`random` from 0 up to 1), but never the one he said last time. */
export function nextLine(log: ReminderLog, kind: ReminderKind, count: number, random: number): number {
  const { line } = entry(log, kind);
  if (count < 2 || line < 0 || line >= count) return Math.floor(random * count);
  return (line + 1 + Math.floor(random * (count - 1))) % count;
}
