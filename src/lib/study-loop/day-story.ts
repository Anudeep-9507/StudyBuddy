import { formatMinutes } from "@/lib/format";
import { addDays, clockTime, daysBetween, localDate, relativeDay, shortTime, weekdayShort, type ISODate } from "./dates";

/**
 * The schedule's history: a day from first to last, short enough to take in at a glance. Runs of the same slot after
 * each other are one entry, with its focus and the breaks taken in it as steps. Break slots are entries of their own,
 * and changes to the plan are one line each, or one line for several of a kind.
 */
export type StoryKind = "focus" | "break" | "added" | "moved" | "changed" | "removed" | "skipped";

export interface StoryStep {
  id: string;
  kind: "focus" | "break";
  time: string;
  label: string;
  /** "25 min", or null while it is still going. */
  amount: string | null;
  /** The timer was stopped between the step before and this one. */
  gap: boolean;
}

export interface StoryEntry {
  id: string;
  kind: StoryKind;
  /** When it began, or the day for a change made on another day. */
  time: string;
  title: string;
  detail: string | null;
  amount: string | null;
  /** How a slot stood after it. */
  state: "now" | "done" | "stopped" | null;
  /** Only when there is more than one thing to tell. */
  steps: StoryStep[];
}

export interface StorySlot {
  id: string;
  title: string;
  startTime: string | null;
  completedAt: string | null;
}

export interface StorySession {
  id: string;
  slotId: string | null;
  /** Its topic or subject, to name focus time whose slot is gone. */
  about: string | null;
  isBreak: boolean;
  day: ISODate;
  startedAt: string;
  endedAt: string | null;
  focusSeconds: number;
}

/** A line of activity_log, as plan-actions.ts and actions.ts write it. */
export interface StoryChange {
  slotId: string | null;
  kind: string;
  title: string;
  detail: string | null;
  at: string;
}

interface Zoned {
  today: ISODate;
  timeZone: string;
}

const TIME = String.raw`\d{1,2}:\d{2} [AP]M`;
const ADDED_TIME = new RegExp(`^${TIME}`);
const START = new RegExp(`start (?:(${TIME})|unset) \u2192 (${TIME})`, "i");
const REORDERED = new RegExp(`now starts (${TIME})`);
const LENGTH = /length (.+?) \u2192 (\d+ h(?: \d+ min)?|\d+ min)/i;
const MADE_ROOM = ", to make room for ";
const MOVED_HERE = "Moved here from ";
const MOVED_TO = "Moved to ";
const STARTED = "Started ";
/** From here on a break with no name of its own is a long one. */
const LONG_BREAK_MINUTES = 15;

/** The date a log line meant by "today", "tomorrow", "yesterday" or "Tue 23" when it was written on `on`. */
function dateOf(word: string, on: ISODate): ISODate | null {
  const near = { today: 0, tomorrow: 1, yesterday: -1 }[word];
  if (near !== undefined) return addDays(on, near);
  for (let n = 2; n <= 31; n++)
    for (const d of [addDays(on, n), addDays(on, -n)]) if (`${weekdayShort(d)} ${Number(d.slice(8))}` === word) return d;
  return null;
}

/** "yesterday", "tomorrow" or "Tue 22 Dec". */
const dayName = (d: ISODate, today: ISODate) => (daysBetween(today, d) === -1 ? "yesterday" : relativeDay(d, today).replace(/^on /, ""));
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const ms = (iso: string) => new Date(iso).getTime();
const amountOf = (milliseconds: number) => (milliseconds < 60_000 ? "Under 1 min" : formatMinutes(Math.floor(milliseconds / 60_000)));
const breakName = (milliseconds: number) => (milliseconds >= LONG_BREAK_MINUTES * 60_000 ? "Long break" : "Break");

interface Piece {
  kind: "focus" | "break";
  from: number;
  /** Null while it is still going. */
  to: number | null;
  restarted?: boolean;
}

/** One run of the timer, cut where the student took a break and came back. What a restart threw away is left out. */
function piecesOf(session: StorySession, timerLines: readonly StoryChange[]): Piece[] {
  const start = ms(session.startedAt);
  const end = session.endedAt ? ms(session.endedAt) : null;
  if (session.isBreak) return [{ kind: "break", from: start, to: end }];
  let pieces: Piece[] = [];
  let now: Piece = { kind: "focus", from: start, to: null };
  for (const line of timerLines) {
    const at = ms(line.at);
    if (at < start || (end !== null && at > end)) continue;
    const next = { timer_break: "break", timer_resumed: "focus" }[line.kind] as Piece["kind"] | undefined;
    if (next && next !== now.kind) {
      pieces.push({ ...now, to: at });
      now = { kind: next, from: at, to: null };
    } else if (line.kind === "timer_restarted" && now.kind === "focus") {
      pieces = [];
      now = { kind: "focus", from: at, to: null, restarted: true };
    }
  }
  // A timer that ran out with StudyBuddy closed is only ended later. Its focus stopped when its time was up.
  const earlier = pieces.reduce((n, p) => n + (p.kind === "focus" ? p.to! - p.from : 0), 0);
  const to = end !== null && now.kind === "focus" ? Math.min(end, now.from + Math.max(0, session.focusSeconds * 1000 - earlier)) : end;
  return [...pieces, { ...now, to }];
}

type Placed = StoryEntry & { at: number };

/** Runs of the same slot after each other, as one entry. */
function focusEntry(runs: readonly { session: StorySession; pieces: Piece[] }[], title: string, completedAt: string | null, clock: (at: number) => string): Placed {
  const steps: StoryStep[] = [];
  /** Runs in a row that were stopped within a minute share one step. */
  let slips = 0;
  runs.forEach(({ session, pieces }, r) => {
    const isSlip = pieces.length === 1 && session.endedAt !== null && session.focusSeconds < 60;
    if (isSlip && slips) {
      slips += 1;
      steps[steps.length - 1].label = `Started, stopped \u00d7${slips}`;
      return;
    }
    slips = isSlip ? 1 : 0;
    pieces.forEach((p, i) =>
      steps.push({
        id: `${session.id}-${i}`,
        kind: p.kind,
        time: clock(p.from),
        label: isSlip
          ? "Started, stopped"
          : p.kind === "break"
            ? p.to === null
              ? "On a break"
              : breakName(p.to - p.from)
            : p.restarted
              ? "Restarted"
              : i > 0
                ? "Back to focus"
                : r > 0
                  ? "Started again"
                  : "Focus",
        amount: p.to === null ? null : amountOf(p.to - p.from),
        gap: r > 0 && i === 0,
      }),
    );
  });
  const last = runs[runs.length - 1].session;
  const seconds = runs.reduce((n, r) => n + r.session.focusSeconds, 0);
  // The slot is marked done in the same moment as the run that finished it ends.
  const state = last.endedAt === null ? "now" : completedAt && ms(last.endedAt) >= ms(completedAt) ? "done" : "stopped";
  const told = steps.length > 1 || slips > 1;
  return {
    id: runs[0].session.id,
    at: runs[0].pieces[0].from,
    kind: "focus",
    time: clock(runs[0].pieces[0].from),
    title,
    detail: null,
    amount: state === "now" && seconds < 60 ? null : amountOf(seconds * 1000),
    state,
    steps: told ? steps : [],
  };
}

type PlanKind = Exclude<StoryKind, "focus" | "break">;
const PLAN_ORDER: PlanKind[] = ["added", "moved", "changed", "removed", "skipped"];
const PLAN_WORD: Record<PlanKind, string> = { added: "Added", moved: "Moved", changed: "Changed", removed: "Removed", skipped: "Skipped" };
const NAMES_SHOWN = 3;

interface Net {
  title: string;
  at: number;
  added?: boolean;
  removed?: boolean;
  skipped?: boolean;
  /** To or from another day. */
  day?: string;
  time?: [from: string | null, to: string];
  length?: [from: string, to: string];
}

/** What several changes in a row come down to: each slot's first place against its last, and slots of a kind together. */
function planEntries(changes: readonly StoryChange[], known: Map<string, string>, day: ISODate, { today, timeZone }: Zoned): Placed[] {
  const nets = new Map<string, Net>();
  for (const c of changes) {
    if (!c.slotId) continue;
    const detail = c.detail ?? "";
    const net: Net = nets.get(c.slotId) ?? { title: c.title, at: ms(c.at) };
    net.title = c.title;
    const move = (from: string | null, to: string) => (net.time = [net.time ? net.time[0] : from, to]);
    const on = localDate(new Date(c.at), timeZone);
    if (c.kind === "block_added") {
      net.added = true;
      const time = ADDED_TIME.exec(detail)?.[0];
      if (time) known.set(c.slotId, time);
    } else if (c.kind === "block_deleted") net.removed = true;
    else if (c.kind === "block_skipped") net.skipped = true;
    else if (c.kind === "block_moved") {
      const from = detail.startsWith(MOVED_HERE);
      const other = dateOf(detail.slice(from ? MOVED_HERE.length : MOVED_TO.length), on);
      net.day = other === day ? undefined : `${from ? "From" : "To"} ${other ? dayName(other, today) : "another day"}`;
    } else if (c.kind === "block_reordered") {
      const to = REORDERED.exec(detail)?.[1];
      if (to) {
        move(known.get(c.slotId) ?? null, to);
        known.set(c.slotId, to);
      }
    } else if (c.kind === "block_edited") {
      const start = START.exec(detail);
      if (start) {
        // A slot that only made way for a break isn't news.
        if (!detail.includes(MADE_ROOM)) move(start[1] ?? null, start[2]);
        known.set(c.slotId, start[2]);
      }
      const length = LENGTH.exec(detail);
      if (length) net.length = [net.length ? net.length[0] : length[1], length[2]];
    }
    nets.set(c.slotId, net);
  }

  const byKind = new Map<PlanKind, { title: string; at: number; id: string; detail: string | null }[]>();
  for (const [id, n] of nets) {
    if (n.added && n.removed) continue;
    const time = n.time && n.time[0] !== n.time[1] ? n.time : null;
    const length = n.length && n.length[0] !== n.length[1] ? n.length : null;
    const [kind, detail]: [PlanKind | null, string | null] = n.removed
      ? ["removed", null]
      : n.skipped
        ? ["skipped", null]
        : n.added
          ? ["added", null]
          : n.day
            ? ["moved", n.day]
            : time
              ? ["moved", time[0] ? `From ${time[0]} to ${time[1]}` : `To ${time[1]}`]
              : length
                ? ["changed", `From ${length[0]} to ${length[1]}`]
                : [null, null];
    if (kind) byKind.set(kind, [...(byKind.get(kind) ?? []), { title: n.title, at: n.at, id, detail }]);
  }
  return PLAN_ORDER.flatMap((kind): Placed[] => {
    const all = byKind.get(kind);
    if (!all) return [];
    const [first] = all;
    const on = localDate(new Date(first.at), timeZone);
    const names = all.slice(0, NAMES_SHOWN).map((x) => x.title);
    if (all.length > NAMES_SHOWN) names.push(`${all.length - NAMES_SHOWN} more`);
    return [
      {
        id: `${kind}-${first.id}-${first.at}`,
        at: first.at,
        kind,
        time: on === day ? clockTime(new Date(first.at), timeZone) : capital(dayName(on, today)),
        title: `${PLAN_WORD[kind]} ${all.length > 1 ? `${all.length} slots` : first.title}`,
        detail: all.length > 1 ? names.join(", ") : first.detail,
        amount: null,
        state: null,
        steps: [],
      },
    ];
  }).toSorted((a, b) => a.at - b.at);
}

/** One day's history, first to last. `sessions` and `changes` are oldest first. */
export function buildDayStory({
  day,
  slots,
  sessions,
  changes,
  ...zoned
}: Zoned & { day: ISODate; slots: readonly StorySlot[]; sessions: readonly StorySession[]; changes: readonly StoryChange[] }): StoryEntry[] {
  const clock = (at: number) => clockTime(new Date(at), zoned.timeZone);
  const slotOf = new Map(slots.map((s) => [s.id, s]));
  const timerLines = changes.filter((c) => c.kind.startsWith("timer_"));
  const planLines = changes.filter((c) => !c.kind.startsWith("timer_"));
  /** What the log called the slot when a run began, for one that has left the day. The line is written just after. */
  const loggedAs = (s: StorySession) => {
    const line = timerLines.find((c) => c.kind === "timer_started" && ms(c.at) >= ms(s.startedAt) && (!s.endedAt || ms(c.at) <= ms(s.endedAt)));
    return line && { id: line.slotId, title: line.title.replace(STARTED, "") };
  };

  const entries: Placed[] = [];
  let runs: { session: StorySession; pieces: Piece[] }[] = [];
  let slotId: string | null = null;
  let title = "";
  const close = () => {
    if (runs.length) entries.push(focusEntry(runs, title, (slotId && slotOf.get(slotId)?.completedAt) || null, clock));
    runs = [];
  };
  for (const session of sessions) {
    const logged = session.slotId && slotOf.has(session.slotId) ? null : loggedAs(session);
    const id = session.slotId ?? logged?.id ?? null;
    const name = (id && slotOf.get(id)?.title) || logged?.title || session.about;
    const pieces = piecesOf(session, timerLines);
    if (session.isBreak) {
      const [{ from, to }] = pieces;
      const length = to === null ? null : to - from;
      // Ended within its first minute it is still on the schedule.
      if (length !== null && length < 60_000) continue;
      close();
      entries.push({
        id: session.id,
        at: from,
        kind: "break",
        time: clock(from),
        title: name && name !== "Break" ? name : length === null ? "Break" : breakName(length),
        detail: null,
        amount: length === null ? null : amountOf(length),
        state: length === null ? "now" : null,
        steps: [],
      });
      continue;
    }
    if (!id || id !== slotId) close();
    slotId = id;
    title = name ?? "Focus time";
    runs.push({ session, pieces });
  }
  close();

  // Changes to the plan go between the entries, together with the others made there on the same day.
  const known = new Map<string, string>();
  const spots = Map.groupBy(planLines, (c) => `${localDate(new Date(c.at), zoned.timeZone)}|${entries.findLastIndex((e) => e.at <= ms(c.at))}`);
  const plan = [...spots.values()].flatMap((lines) => planEntries(lines, known, day, zoned));
  // Sorting keeps the order of equals, and a group sits where its first change was made.
  return [...entries, ...plan].toSorted((a, b) => a.at - b.at).map(({ id, kind, time, title, detail, amount, state, steps }) => ({ id, kind, time, title, detail, amount, state, steps }));
}

/** What to know about one slot before changing it: focus time already on it, and where it was before. Often nothing. */
export function buildSlotStory({
  day,
  slot,
  sessions,
  changes,
  ...zoned
}: Zoned & { day: ISODate; slot: StorySlot; sessions: readonly StorySession[]; changes: readonly StoryChange[] }): string[] {
  const lines: string[] = [];
  const minutes = Math.floor(sessions.reduce((n, s) => n + s.focusSeconds, 0) / 60);
  if (minutes) {
    const days = new Set(sessions.filter((s) => s.focusSeconds >= 60).map((s) => s.day));
    lines.push(`${formatMinutes(minutes)} focused${days.size === 1 ? ` ${dayName([...days][0], zoned.today)}` : ""}`);
  }
  // Without its first line the slot isn't "added" here, only moved.
  const [move] = planEntries(changes.filter((c) => c.kind !== "block_added"), new Map(addedTimes(changes)), day, zoned);
  const now = slot.startTime && shortTime(slot.startTime);
  if (move?.kind === "moved" && move.detail && !(now && move.detail === `To ${now}`)) lines.push(`Moved ${move.detail[0].toLowerCase()}${move.detail.slice(1)}`);
  return lines;
}

function addedTimes(changes: readonly StoryChange[]): [string, string][] {
  return changes.flatMap((c): [string, string][] => {
    const time = c.kind === "block_added" && c.slotId ? ADDED_TIME.exec(c.detail ?? "")?.[0] : null;
    return time ? [[c.slotId!, time]] : [];
  });
}
