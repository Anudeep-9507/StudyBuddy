import { formatMinutes } from "@/lib/format";
import { localDate, localTime, shortTime, timeToMinutes, type ISODate } from "./dates";

export type AgendaKind = "session" | "revision" | "task" | "break";
export type AgendaStatus = "done" | "now" | "next" | "planned" | "skipped";

/** A plan item for today with its subject and topic names, as the Today loader reads it. */
export interface PlanItem {
  id: string;
  kind: AgendaKind;
  title: string;
  note?: string | null;
  /** When it is planned for. */
  startTime?: string | null;
  /** When its timer really started, as "HH:MM", once it has (see actualStart). The plan keeps its own time. */
  startedAt?: string | null;
  durationMinutes?: number | null;
  status: "planned" | "done" | "skipped";
  subjectId?: string | null;
  subject?: string | null;
  topicId?: string | null;
  topic?: string | null;
  position?: number;
  /** Done only after its full time. Locked on its day. */
  mandatory?: boolean;
  /** It is on every day after, too. */
  repeatsDaily?: boolean;
}

export interface SessionSummary {
  focusSeconds: number;
  ended: boolean;
  planItemId?: string | null;
}

export interface DaySummary {
  goalMinutes: number;
  doneMinutes: number;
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

export function buildDaySummary(input: {
  goalMinutes: number;
  sessions: readonly SessionSummary[];
}): DaySummary {
  const doneMinutes = Math.floor(input.sessions.reduce((s, x) => s + x.focusSeconds, 0) / 60);
  return {
    goalMinutes: input.goalMinutes,
    doneMinutes,
  };
}

/** A run of the timer on a slot. */
export interface SlotRun {
  started_at: string;
  ended_at: string | null;
  focus_seconds: number;
}

/**
 * When a slot was really started, as "HH:MM" in the student's zone: its first run on its own day. A run stopped within
 * its first minute was a slip and doesn't count, unless it is all a finished slot has. Null when it hasn't been started.
 */
export function actualStart(slot: Pick<PlanItem, "kind" | "status">, runs: readonly SlotRun[], day: ISODate | null, timeZone: string): string | null {
  const own = runs.filter((r) => localDate(new Date(r.started_at), timeZone) === day).sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const counts = (r: SlotRun) => !r.ended_at || (slot.kind === "break" ? Date.parse(r.ended_at) - Date.parse(r.started_at) >= 60_000 : r.focus_seconds >= 60);
  const first = own.find(counts) ?? (slot.status === "done" ? own.at(-1) : undefined);
  return first ? localTime(new Date(first.started_at), timeZone) : null;
}

/** The time to show for a slot: when it was started, or else when it is planned for. */
export const shownTime = (a: AgendaEntry): string => (a.planItem.startedAt ? shortTime(a.planItem.startedAt) : a.time);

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

/** How far from the current time a slot can start and still be meant for now, in minutes. */
const NOW_WITHIN = 5;

/** Whether a slot at `start` ("HH:MM") is meant for right now, `now` being minutes since midnight. */
export const startsNow = (start: string, now: number): boolean => Math.abs(timeToMinutes(start) - now) <= NOW_WITHIN;

/** The first of `slots` that is on at the same time as one from `start` ("HH:MM") for `minutes`. Back to back is fine. */
export function overlapping<T extends Omit<OrderedSlot, "id">>(slots: readonly T[], start: string, minutes: number): T | undefined {
  const from = timeToMinutes(start);
  return slots
    .filter((s) => s.startTime && timeToMinutes(s.startTime) < from + minutes && from < timeToMinutes(s.startTime) + (s.durationMinutes ?? 0))
    .sort(sortItems)[0];
}

/**
 * New start times for the slots after a break that starts at `start` ("HH:MM") for `minutes`, so it fits between them:
 * each one it runs into moves to where the one before it ends, and a gap further on takes up the rest. Slots that
 * started before the break stay. Null when the last one would be pushed past midnight.
 */
export function makeRoom(slots: readonly OrderedSlot[], start: string, minutes: number): { id: string; startTime: string }[] | null {
  const from = timeToMinutes(start);
  let at = from + minutes;
  const moves: { id: string; startTime: string }[] = [];
  for (const s of slots.filter((s) => s.startTime && timeToMinutes(s.startTime) >= from).sort(sortItems)) {
    if (timeToMinutes(s.startTime!) >= at) break;
    if (at >= 24 * 60) return null;
    moves.push({ id: s.id, startTime: `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}` });
    at += s.durationMinutes ?? 0;
  }
  return moves;
}

/** Where a new break goes, and the slot it follows or comes before, by name. */
export interface BreakPlace {
  startTime: string;
  after?: string;
  before?: string;
}

/**
 * Where a break of `minutes` goes by itself, so adding one needs no choices. Between two slots, with the last one just
 * finished, it is next. Otherwise it follows the slot that is on or up next, or the first after that without a break
 * yet. With nothing to study it takes the next free time. `running` is the slot on the timer and when it ends, in
 * minutes since midnight; `now` is null on other days. Null when the day has no room left.
 */
export function breakPlace(slots: readonly PlanItem[], running: { id: string; endsAt: number } | null, minutes: number, now: number | null): BreakPlace | null {
  const day = slots.filter((s) => s.startTime).sort(sortItems);
  const isOpen = (s: PlanItem) => s.status === "planned" || s.id === running?.id;
  const next = day.find(isOpen);
  const last = day.findLast((s) => !isOpen(s));
  if (!running && next && next.kind !== "break" && last?.status === "done" && last.kind !== "break") {
    return { startTime: next.startTime!.slice(0, 5), before: next.title };
  }
  const study = day.filter((s) => isOpen(s) && s.kind !== "break");
  const after = study.find((s) => day[day.indexOf(s) + 1]?.kind !== "break") ?? study.at(-1);
  if (after) {
    const end = after.id === running?.id ? running.endsAt : timeToMinutes(after.startTime!) + (after.durationMinutes ?? 0);
    if (end < 24 * 60) return { startTime: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`, after: after.title };
  }
  const startTime = nextFreeStart(day.filter(isOpen), minutes, now);
  return startTime ? { startTime } : null;
}

/**
 * The breaks that starting slot `id` leaves behind: the ones waiting at the head of the day when the study slot right
 * after them is started instead.
 */
export function passedBreaks(slots: readonly (SortKey & Pick<PlanItem, "id" | "kind" | "status">)[], id: string): string[] {
  const waiting = slots.filter((s) => s.status === "planned").sort(sortItems);
  const first = waiting.findIndex((s) => s.kind !== "break");
  return waiting[first]?.id === id ? waiting.slice(0, first).map((s) => s.id) : [];
}

/** The study slot waiting right after the break that is up next, which can be started instead of it. */
export function afterBreak(agenda: readonly AgendaEntry[]): AgendaEntry | undefined {
  return agenda.find((a) => a.status === "next")?.kind === "break" ? agenda.find((a) => a.status === "planned" && a.kind !== "break") : undefined;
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
