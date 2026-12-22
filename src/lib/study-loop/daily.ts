import { timeToMinutes } from "./dates";
import { DEFAULT_SLOT_MINUTES } from "./timer";

/**
 * Slots that repeat daily. The daily routine (table `routines`) stores the shape of each repeating slot, not which slot
 * it came from, so a day's slots are matched to it by what they are.
 */
export interface DailyBlock {
  kind: string;
  title: string;
  note?: string | null;
  start_time?: string | null;
  duration_minutes?: number | null;
  subject_id?: string | null;
  topic_id?: string | null;
  mandatory?: boolean;
  position?: number;
}

export type DailySlot = Pick<DailyBlock, "kind" | "title" | "start_time" | "subject_id" | "topic_id"> & { id: string };

type Shape = Omit<DailySlot, "id">;

const what = (s: Shape) => JSON.stringify([s.kind, s.title, s.subject_id ?? null, s.topic_id ?? null]);
const time = (s: Shape) => s.start_time?.slice(0, 5) ?? "";

/** The same slot at the same time. */
export const sameSlot = (a: Shape, b: Shape) => what(a) === what(b) && time(a) === time(b);

/**
 * Which routine block each of one day's slots stands for, by slot id. The start time tells twins apart; a slot whose
 * time was changed on that day alone (dragging the order does that) still matches when nothing else could be meant.
 */
export function matchDaily(slots: readonly DailySlot[], blocks: readonly DailyBlock[]): Map<string, number> {
  const found = new Map<string, number>();
  const taken = new Set<number>();
  for (const s of slots) {
    const i = blocks.findIndex((b, n) => !taken.has(n) && sameSlot(s, b));
    if (i < 0) continue;
    found.set(s.id, i);
    taken.add(i);
  }
  for (const s of slots) {
    if (found.has(s.id)) continue;
    const twins = slots.filter((x) => !found.has(x.id) && what(x) === what(s));
    const open = blocks.flatMap((b, n) => (!taken.has(n) && what(b) === what(s) ? [n] : []));
    if (twins.length !== 1 || open.length !== 1) continue;
    found.set(s.id, open[0]);
    taken.add(open[0]);
  }
  return found;
}

/** A slot as repeating a day needs it. */
export interface RepeatSlot extends DailySlot {
  duration_minutes: number | null;
  position: number;
  status: string;
}

export interface RepeatPlan<S> {
  /** What to add, with the start time each gets there. `daily` when it is the day's own copy of a repeating slot. */
  copies: { slot: S; startTime: string | null; daily: boolean }[];
  /** Ids of the slots the copies replace. */
  remove: string[];
  /** How many copies got a later time than the original's, because theirs was taken. */
  moved: number;
  /** How many slots found no free time before midnight and are left out. */
  noRoom: number;
}

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Lays one day's slots (`from`) onto another day that may have some already (`to`). Slots that repeat daily (`blocks`)
 * stay where they are on that day and aren't copied on top of themselves. With `replace`, its other planned slots go.
 * A copy whose time is taken starts at the next free time, so nothing overlaps.
 */
export function planRepeat<S extends RepeatSlot>(from: readonly S[], to: readonly RepeatSlot[], blocks: readonly DailyBlock[], replace: boolean): RepeatPlan<S> {
  const dailyFrom = matchDaily(from, blocks);
  const dailyTo = matchDaily(to, blocks);
  const goes = (s: RepeatSlot) => replace && s.status === "planned" && !dailyTo.has(s.id);
  const stays = to.filter((s) => !goes(s));
  const there = new Set(dailyTo.values());

  const span = (start: number, minutes: number | null) => ({ start, end: start + (minutes ?? DEFAULT_SLOT_MINUTES) });
  const busy = stays.flatMap((s) => (s.start_time && s.status !== "skipped" ? [span(timeToMinutes(s.start_time), s.duration_minutes)] : []));
  const plan: RepeatPlan<S> = { copies: [], remove: to.filter(goes).map((s) => s.id), moved: 0, noRoom: 0 };
  const startOf = (s: RepeatSlot) => (s.start_time ? timeToMinutes(s.start_time) : 24 * 60);

  for (const slot of [...from].sort((a, b) => startOf(a) - startOf(b) || a.position - b.position)) {
    const block = dailyFrom.get(slot.id);
    if ((block !== undefined && there.has(block)) || stays.some((s) => sameSlot(s, slot))) continue;
    const daily = block !== undefined;
    if (!slot.start_time) {
      plan.copies.push({ slot, startTime: null, daily });
      continue;
    }
    const wanted = timeToMinutes(slot.start_time);
    let at = span(wanted, slot.duration_minutes);
    for (let hit; (hit = busy.find((b) => at.start < b.end && b.start < at.end)); ) at = span(hit.end, slot.duration_minutes);
    if (at.start >= 24 * 60) {
      plan.noRoom++;
      continue;
    }
    if (at.start !== wanted) plan.moved++;
    busy.push(at);
    plan.copies.push({ slot, startTime: clock(at.start), daily });
  }
  return plan;
}
