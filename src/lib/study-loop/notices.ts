import { daysBetween, localDate, localMinutes, shortTime, timeToMinutes, type ISODate } from "./dates";
import type { OpenSession } from "./session";
import { breakView, computeTimer, elapsedMs, type TimerSession } from "./timer";

/** What the bell is built from, loaded with the shell (see server/notices.ts). */
export interface NoticeData {
  timeZone: string;
  serverNow: number;
  /** Slots still planned for today and tomorrow, so a tab left open overnight keeps reminding. */
  slots: { id: string; title: string; date: ISODate; startTime: string; durationMinutes: number | null }[];
  /** Topics with a revision due today or earlier, soonest first. */
  revisions: { topic: string; dueOn: ISODate }[];
  session: OpenSession | null;
}

export interface Notice {
  /** Stays the same while the notice is about the same thing, so reading it once is enough. */
  id: string;
  kind: "slot" | "revision" | "timer";
  title: string;
  body: string;
  href: string;
  /** A browser notification goes with it, once. */
  push: boolean;
}

/** How early the bell lists a slot when slot reminders are off. */
const QUIET_LEAD = 5;
/** A slot this many minutes past its start is listed but no longer announced. */
const PUSH_GRACE = 1;

/**
 * Everything worth telling the student right now, most urgent first: a break or session that is over, slots about
 * to start or waiting, then revisions due. `lead` is how many minutes before a slot the reminder comes; null is off.
 */
export function buildNotices(data: NoticeData, now: number, lead: number | null): Notice[] {
  const at = new Date(now);
  const today = localDate(at, data.timeZone);
  const minute = localMinutes(at, data.timeZone);
  const notices: Notice[] = [];

  if (data.session) {
    const { id, timer } = data.session;
    if (breakView(timer, now)?.over) {
      notices.push({
        id: `break:${id}:${timer.pausedAt}`,
        kind: "timer",
        title: "Break\u2019s over",
        body: "Focus mode is waiting for you.",
        href: "/today",
        push: false,
      });
    } else if (computeTimer(timer, now).finished) {
      notices.push({ id: `done:${id}`, kind: "timer", title: "Session done", body: "Open Today to log your time.", href: "/today", push: false });
    }
  }

  const slots = data.slots
    .filter((s) => s.date === today && s.id !== data.session?.planItemId)
    .map((s) => ({ ...s, wait: timeToMinutes(s.startTime) - minute }))
    .filter((s) => s.wait <= (lead ?? QUIET_LEAD))
    .sort((a, b) => b.wait - a.wait);
  for (const s of slots) {
    const time = shortTime(s.startTime);
    notices.push({
      id: `slot:${s.id}:${s.date}:${s.startTime.slice(0, 5)}`,
      kind: "slot",
      title: s.wait > 0 ? `${s.title} starts in ${s.wait} min` : s.wait === 0 ? `${s.title} starts now` : `${s.title} hasn\u2019t started`,
      body: `Planned for ${time}${s.durationMinutes ? `, ${s.durationMinutes} min` : ""}.`,
      href: "/today",
      push: lead !== null && s.wait >= -PUSH_GRACE,
    });
  }

  const due = data.revisions.filter((r) => r.dueOn <= today);
  if (due.length) {
    const overdue = due.filter((r) => daysBetween(r.dueOn, today) > 0).length;
    const names = due.slice(0, 2).map((r) => r.topic);
    const rest = due.length - names.length;
    notices.push({
      id: `revisions:${today}`,
      kind: "revision",
      title: `${due.length} ${due.length === 1 ? "revision" : "revisions"} ${overdue === due.length ? "overdue" : overdue ? `due, ${overdue} overdue` : "due today"}`,
      body: `${names.join(", ")}${rest ? ` and ${rest} more` : ""}.`,
      href: "/revision",
      push: false,
    });
  }
  return notices;
}

/** The timer moving on by itself, worth telling the student about. */
export interface TimerCue {
  /** Where it is now: on a break, a taken break that waits for Resume, back in focus, or at the end of the plan. */
  stage: "break" | "waiting" | "focus" | "done";
  /** The segment it moved to; -1 for a taken break or a finished plan. */
  segment: number;
  title: string;
  body: string;
  /** Only the end of a break rings the alarm. */
  ring: boolean;
}

/** A planned break that ended longer ago than this (the laptop slept) no longer rings over the focus slot. */
const LATE_SECONDS = 60;

/**
 * What the timer did on its own between two moments, or null when nothing worth telling happened. `timer` must be
 * unchanged in that time: a button press is the student's doing, so it starts a new watch instead (see TimerAlarm).
 */
export function timerCue(timer: TimerSession, from: number, to: number): TimerCue | null {
  if (timer.pausedAt != null) {
    if (breakView(timer, from)?.over || !breakView(timer, to)?.over) return null;
    return { stage: "waiting", segment: -1, title: "Break\u2019s over", body: "Focus mode is waiting for you.", ring: true };
  }
  const before = computeTimer(timer, from);
  const now = computeTimer(timer, to);
  if (before.finished || before.segmentIndex === now.segmentIndex) return null;
  const segment = now.finished ? -1 : now.segmentIndex;
  const past = timer.segments.slice(0, now.finished ? undefined : segment);
  const late = elapsedMs(timer, to) / 1000 - past.reduce((n, s) => n + s.minutes * 60, 0);
  const ring = past.at(-1)?.kind === "break" && late < LATE_SECONDS;
  if (now.finished) return { stage: "done", segment, title: "Session done", body: "Open Today to log your time.", ring };
  const { kind, minutes } = timer.segments[segment];
  return kind === "break"
    ? { stage: "break", segment, title: "Break time", body: `${Math.round(minutes)} min. Look away from the screen.`, ring: false }
    : { stage: "focus", segment, title: ring ? "Break\u2019s over" : "Back to focus", body: `${minutes} min of focus.`, ring };
}

/** True while the student is on a break, planned or taken, including one that has run over. */
export function isOnBreak(session: OpenSession | null, now: number): boolean {
  if (!session) return false;
  const view = computeTimer(session.timer, now);
  return session.timer.pausedAt != null || view.mode === "break";
}
