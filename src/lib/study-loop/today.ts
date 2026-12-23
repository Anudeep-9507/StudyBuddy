import { formatMinutes } from "@/lib/format";
import { addDays, localDate, localMinutes, shortTime, timeToMinutes, type ISODate } from "./dates";

export type AgendaKind = "session" | "revision" | "task" | "break";
export type AgendaStatus = "done" | "now" | "next" | "planned" | "skipped";
export type DayStatus = "on-track" | "behind" | "done" | "not-started";

/** A plan item for today with its subject and topic names, as the Today loader reads it. */
export interface PlanItem {
  id: string;
  kind: AgendaKind;
  title: string;
  note?: string | null;
  startTime?: string | null;
  durationMinutes?: number | null;
  status: "planned" | "done" | "skipped";
  subjectId?: string | null;
  subject?: string | null;
  topicId?: string | null;
  topic?: string | null;
  position?: number;
  /** The day counts towards the streak only if this slot is done. Locked on its day. */
  mandatory?: boolean;
  /** It is on every day after, too. */
  repeatsDaily?: boolean;
}

export interface SessionSummary {
  focusSeconds: number;
  ended: boolean;
  planItemId?: string | null;
}

export interface DayProgress {
  day: ISODate;
  focusMinutes: number;
  goalMinutes: number;
  /** Mandatory slots of the day that are not done. */
  mandatoryLeft?: number;
}

export interface DaySummary {
  goalMinutes: number;
  doneMinutes: number;
  status: DayStatus;
  streak: number;
}

export interface AgendaEntry {
  id: string;
  planItem: PlanItem;
  time: string;
  kind: AgendaKind;
  subject?: string;
  duration?: string;
  title: string;
  status: AgendaStatus;
  note?: string;
}

/** The study day used to judge pace: 08:00 to 22:00 local time. */
const DAY_START = 8 * 60;
const DAY_END = 22 * 60;
/** How far behind the steady pace counts as "Behind plan". */
const BEHIND_SLACK = 30;

export function dayStatus(doneMinutes: number, goalMinutes: number, minutesOfDay: number): DayStatus {
  if (goalMinutes <= 0 || doneMinutes >= goalMinutes) return "done";
  if (doneMinutes <= 0) return "not-started";
  const share = Math.min(1, Math.max(0, (minutesOfDay - DAY_START) / (DAY_END - DAY_START)));
  return doneMinutes < goalMinutes * share - BEHIND_SLACK ? "behind" : "on-track";
}

/**
 * Consecutive days on which the daily goal was met and every mandatory slot was done, ending today if today
 * already counts, otherwise ending yesterday (so the streak doesn't read as broken while today is still in progress).
 */
export function streakLength(days: readonly DayProgress[], today: ISODate): number {
  const met = new Set(days.filter((d) => d.goalMinutes > 0 && d.focusMinutes >= d.goalMinutes && !d.mandatoryLeft).map((d) => d.day));
  let day = met.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (met.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export function buildDaySummary(input: {
  now: Date;
  timeZone: string;
  goalMinutes: number;
  sessions: readonly SessionSummary[];
  history: readonly DayProgress[];
  /** Today's mandatory slots that are not done. */
  mandatoryLeft?: number;
}): DaySummary {
  const today = localDate(input.now, input.timeZone);
  const minutes = localMinutes(input.now, input.timeZone);
  const doneMinutes = Math.floor(input.sessions.reduce((s, x) => s + x.focusSeconds, 0) / 60);
  const history = input.history.filter((d) => d.day !== today);
  history.push({ day: today, focusMinutes: doneMinutes, goalMinutes: input.goalMinutes, mandatoryLeft: input.mandatoryLeft });
  return {
    goalMinutes: input.goalMinutes,
    doneMinutes,
    status: dayStatus(doneMinutes, input.goalMinutes, minutes),
    streak: streakLength(history, today),
  };
}

type SortKey = Pick<PlanItem, "startTime" | "position">;

export function sortItems(a: SortKey, b: SortKey): number {
  const ta = a.startTime ? timeToMinutes(a.startTime) : Number.POSITIVE_INFINITY;
  const tb = b.startTime ? timeToMinutes(b.startTime) : Number.POSITIVE_INFINITY;
  // Both can be Infinity (no time), whose difference is NaN and falls through to the position.
  return ta - tb || (a.position ?? 0) - (b.position ?? 0);
}

/** The parts of a slot that decide its place in the day. */
export interface OrderedSlot {
  id: string;
  startTime?: string | null;
  durationMinutes?: number | null;
}

/**
 * Times and positions for a day's slots after the student reorders them. `before` is the old order, `ids` the new
 * one. The day still starts when it did, slots follow each other by their own lengths, and the gaps between them
 * stay where they were, so times never run backwards or overlap more than they already did. A slot without a time
 * gets one when it is moved ahead of a timed slot.
 */
export function reorderSlots(before: readonly OrderedSlot[], ids: readonly string[]): { id: string; startTime: string | null; position: number }[] {
  const byId = new Map(before.map((b) => [b.id, b]));
  const after = ids.flatMap((id) => byId.get(id) ?? []);
  const timed = before.filter((b) => b.startTime);
  const start = (b: OrderedSlot) => timeToMinutes(b.startTime as string);
  const gaps = timed.slice(1).map((b, i) => start(b) - start(timed[i]) - (timed[i].durationMinutes ?? 0));
  const lastTimed = after.reduce((last, b, i) => (b.startTime ? i : last), -1);
  let at = timed.length ? start(timed[0]) : 0;
  return after.map((b, i) => {
    if (i > lastTimed) return { id: b.id, startTime: null, position: i + 1 };
    if (i > 0) at = Math.max(at, at + (after[i - 1].durationMinutes ?? 0) + (gaps[i - 1] ?? 0));
    const m = Math.min(at, 24 * 60 - 1);
    const startTime = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    return { id: b.id, startTime, position: i + 1 };
  });
}

/** Which of `total` steps to show when only `fit` have room: the one at `at` with the one before it, then what follows. */
export function stepWindow(total: number, fit: number, at: number): { from: number; to: number } {
  const size = Math.min(total, Math.max(1, fit));
  const from = Math.max(0, Math.min(size > 1 ? at - 1 : at, total - size));
  return { from, to: from + size };
}

const FREE_STEP = 5;
/** When a day without slots starts, for a first suggestion. */
const FIRST_START = 9 * 60;

/**
 * The first free time for a slot of `minutes`, as "HH:MM": in the first gap long enough, or after the last slot. Today
 * it looks from `now` (minutes since midnight) on; on another day, from that day's first slot. Null when the day has no
 * room left.
 */
export function nextFreeStart(slots: readonly Omit<OrderedSlot, "id">[], minutes: number, now: number | null): string | null {
  const round = (m: number) => Math.ceil(m / FREE_STEP) * FREE_STEP;
  const taken = slots
    .flatMap((s) => (s.startTime ? [{ start: timeToMinutes(s.startTime), end: timeToMinutes(s.startTime) + (s.durationMinutes ?? 0) }] : []))
    .sort((a, b) => a.start - b.start);
  let at = round(now ?? taken[0]?.start ?? FIRST_START);
  for (const t of taken) {
    if (at + minutes <= t.start) break;
    at = Math.max(at, round(t.end));
  }
  return at < 24 * 60 ? `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}` : null;
}

/** The agenda as it will look once `ids` is saved: slots in that order with their new times, and `next` moved along. */
export function reorderAgenda(agenda: readonly AgendaEntry[], ids: readonly string[]): AgendaEntry[] {
  const items = new Map(agenda.map((a) => [a.id, a.planItem]));
  const running = agenda.find((a) => a.status === "now")?.id;
  const placed = reorderSlots(agenda.map((a) => a.planItem), ids).map(
    ({ id, startTime, position }): PlanItem => ({ ...items.get(id)!, startTime, position }),
  );
  return buildAgenda(placed, running);
}

/**
 * Today's plan as timeline slots. The slot the running session belongs to is `now`; the first other planned
 * slot is `next` (the only one with a primary Start); finished slots stay in place.
 */
export function buildAgenda(items: readonly PlanItem[], runningPlanItemId?: string | null): AgendaEntry[] {
  let nextGiven = false;
  return [...items].sort(sortItems).map((item) => {
    let status: AgendaStatus;
    let note: string | undefined = item.note ?? undefined;
    if (item.status === "done") {
      status = "done";
    } else if (item.status === "skipped") {
      status = "skipped";
      note = item.note || "Skipped";
    } else if (item.id === runningPlanItemId) {
      status = "now";
      note = undefined;
    } else if (!nextGiven) {
      status = "next";
      nextGiven = true;
    } else {
      status = "planned";
    }
    return {
      id: item.id,
      planItem: item,
      time: item.startTime ? shortTime(item.startTime) : "",
      kind: item.kind,
      subject: item.subject ?? undefined,
      duration: item.durationMinutes ? formatMinutes(item.durationMinutes) : undefined,
      title: item.title,
      status,
      note,
    };
  });
}
