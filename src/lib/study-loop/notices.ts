import { daysBetween, localDate, localMinutes, shortTime, timeToMinutes, type ISODate } from "./dates";
import type { OpenSession } from "./session";
import { breakView, computeTimer } from "./timer";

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
        body: "Your focus timer is waiting for you.",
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
      id: `slot:${s.id}:${s.date}:${time}`,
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

export interface TimerCue {
  title: string;
  body: string;
}

/** Where the timer stands, as a value that only changes when something worth ringing about may have happened. */
export function timerStage(session: OpenSession, now: number): string {
  const rest = breakView(session.timer, now);
  if (rest) return rest.over ? "over" : "rest";
  const view = computeTimer(session.timer, now);
  return view.finished ? "done" : String(view.segmentIndex);
}

/** The alarm for the timer moving on by itself from one stage to the next, or null when the student moved it. */
export function timerCue(session: OpenSession, from: string, to: string): TimerCue | null {
  if (from === to) return null;
  if (to === "over") return from === "rest" ? { title: "Break\u2019s over", body: "Your focus timer is waiting for you." } : null;
  if (from === "rest" || from === "over" || to === "rest") return null;
  if (to === "done") return { title: "Session done", body: "Open Today to log your time." };
  if (from === "done" || Number(to) <= Number(from)) return null;
  const segment = session.timer.segments[Number(to)];
  return segment.kind === "break"
    ? { title: "Break time", body: `${segment.minutes} min. Look away from the screen.` }
    : { title: "Back to focus", body: `${segment.minutes} min of focus.` };
}

/** True while the student is on a break, planned or taken, including one that has run over. */
export function isOnBreak(session: OpenSession | null, now: number): boolean {
  if (!session) return false;
  const view = computeTimer(session.timer, now);
  return session.timer.pausedAt != null || view.mode === "break";
}
