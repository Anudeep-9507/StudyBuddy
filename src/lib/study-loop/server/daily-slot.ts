import "server-only";

import type { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { matchDaily, sameSlot, type DailyBlock } from "../daily";
import { addDays, type ISODate } from "../dates";

type Client = Awaited<ReturnType<typeof createClient>>;

/** How far ahead Today shows, counting today. The routine is laid onto these days. */
export const PLAN_DAYS = 7;
/** The database's limit on a routine. */
const MAX_BLOCKS = 60;

/** What repeats of a slot, in plan_items' column names. */
export type DailyFields = Required<Omit<DailyBlock, "position">>;

interface StoredRoutine {
  blocks: DailyBlock[];
  startsOn: ISODate;
  filledThrough: ISODate;
}

/** The routine. A subject or topic deleted since is dropped from its blocks, as the database does for the slots themselves. */
export async function loadRoutine(supabase: Client): Promise<StoredRoutine | null> {
  const { data, error } = await supabase.from("routines").select("blocks, starts_on, filled_through").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const blocks = data.blocks as unknown as DailyBlock[];
  const [subjects, topics] = await Promise.all([
    existing(supabase, "subjects", blocks.map((b) => b.subject_id)),
    existing(supabase, "topics", blocks.map((b) => b.topic_id)),
  ]);
  const kept = blocks.map((b) => ({
    ...b,
    subject_id: b.subject_id && subjects.has(b.subject_id) ? b.subject_id : null,
    topic_id: b.topic_id && topics.has(b.topic_id) ? b.topic_id : null,
  }));
  return { blocks: kept, startsOn: data.starts_on as ISODate, filledThrough: data.filled_through as ISODate };
}

/** Which of these ids are still in the table. */
async function existing(supabase: Client, table: "subjects" | "topics", ids: (string | null | undefined)[]): Promise<Set<string>> {
  const wanted = [...new Set(ids.filter((id) => id != null))];
  if (!wanted.length) return new Set();
  const { data, error } = await supabase.from(table).select("id").in("id", wanted);
  if (error) throw new Error(error.message);
  return new Set(data.map((r) => r.id));
}

/** Which block of the routine a slot stands for, or -1. */
export async function dailyIndex(supabase: Client, routine: StoredRoutine | null, slotId: string, day: string): Promise<number> {
  if (!routine) return -1;
  const { data, error } = await supabase.from("plan_items").select("id, kind, title, start_time, subject_id, topic_id").eq("plan_date", day);
  if (error) throw new Error(error.message);
  return matchDaily(data, routine.blocks).get(slotId) ?? -1;
}

async function saveRoutine(supabase: Client, blocks: DailyBlock[], startsOn: ISODate, filledThrough: ISODate) {
  const { error } = blocks.length
    ? await supabase
        .from("routines")
        .upsert({ blocks: blocks as unknown as Json, starts_on: startsOn, filled_through: filledThrough }, { onConflict: "user_id" })
    : // An empty routine is no routine. Row security keeps this to the student's own.
      await supabase.from("routines").delete().not("user_id", "is", null);
  if (error) throw new Error(error.message);
}

/** Every slot planned after `day`, by day. */
async function daysAfter(supabase: Client, day: ISODate) {
  const { data, error } = await supabase
    .from("plan_items")
    .select("id, plan_date, kind, title, start_time, subject_id, topic_id, status, position, from_routine")
    .gt("plan_date", day);
  if (error) throw new Error(error.message);
  const byDay = new Map<string, typeof data>();
  for (const s of data) if (s.plan_date) byDay.set(s.plan_date, [...(byDay.get(s.plan_date) ?? []), s]);
  return byDay;
}

/**
 * Renaming a subject or topic renames the slots called after it, too: the planned ones from today on and the daily
 * routine. A slot with a name of its own keeps it.
 */
export async function renameSlots(supabase: Client, column: "subject_id" | "topic_id", id: string, from: string, to: string, today: ISODate) {
  const { error } = await supabase
    .from("plan_items")
    .update({ title: to })
    .eq(column, id)
    .eq("title", from)
    .eq("status", "planned")
    .gte("plan_date", today);
  if (error) throw new Error(error.message);
  const routine = await loadRoutine(supabase);
  if (!routine?.blocks.some((b) => b[column] === id && b.title === from)) return;
  const blocks = routine.blocks.map((b) => (b[column] === id && b.title === from ? { ...b, title: to } : b));
  await saveRoutine(supabase, blocks, routine.startsOn, routine.filledThrough);
}

/**
 * Makes a slot repeat daily, carries an edit to its copies, or stops it repeating. `index` is the routine block it stood
 * for before this save (-1 for none) and `before` its fields then. Only the days after both today and the slot's own day
 * change, and of those only copies not done yet. Returns whether anything about the repeat changed.
 */
export async function saveDaily(
  supabase: Client,
  {
    routine,
    index,
    before,
    now,
    day,
    today,
    repeat,
  }: {
    routine: StoredRoutine | null;
    index: number;
    before: DailyFields | null;
    now: DailyFields;
    day: ISODate;
    today: ISODate;
    repeat: boolean;
  },
): Promise<boolean> {
  const blocks = routine?.blocks ?? [];
  const after = day > today ? day : today;

  if (index < 0) {
    if (!repeat) return false;
    if (blocks.length >= MAX_BLOCKS) throw new Error("too many repeating slots");
    const through = routine && routine.filledThrough > today ? routine.filledThrough : addDays(today, PLAN_DAYS - 1);
    if (!blocks.some((b) => sameSlot(b, now))) {
      const position = Math.max(0, ...blocks.map((b) => b.position ?? 0)) + 1;
      await saveRoutine(supabase, [...blocks, { ...now, position }], routine?.startsOn ?? addDays(today, 1), through);
    }
    const planned = await daysAfter(supabase, after);
    const copies = [];
    for (let d = addDays(after, 1); d <= through; d = addDays(d, 1)) {
      const there = planned.get(d) ?? [];
      if (there.some((s) => sameSlot(s, now))) continue;
      copies.push({ ...now, plan_date: d, position: Math.max(0, ...there.map((s) => s.position)) + 1, from_routine: true });
    }
    if (copies.length) {
      const { error } = await supabase.from("plan_items").insert(copies);
      if (error) throw new Error(error.message);
    }
    return true;
  }

  // Found before the routine changes, since they are matched against it.
  const copies = [...(await daysAfter(supabase, after)).values()].flatMap((slots) => {
    const daily = matchDaily(slots, blocks);
    return slots.filter((s) => daily.get(s.id) === index && s.from_routine && s.status === "planned");
  });
  const { startsOn, filledThrough } = routine!;

  if (!repeat) {
    await saveRoutine(supabase, blocks.filter((_, i) => i !== index), startsOn, filledThrough);
    if (copies.length) {
      const { error } = await supabase.from("plan_items").delete().in("id", copies.map((c) => c.id));
      if (error) throw new Error(error.message);
    }
    return true;
  }

  // Only what was edited, so a time that differs on this day alone stays this day's.
  const patch = Object.fromEntries(
    Object.entries(now).filter(([k, v]) => {
      const old = before?.[k as keyof DailyFields] ?? null;
      return k === "start_time" ? String(old ?? "").slice(0, 5) !== String(v ?? "").slice(0, 5) : old !== v;
    }),
  ) as Partial<DailyFields>;
  if (!Object.keys(patch).length) return false;
  await saveRoutine(supabase, blocks.map((b, i) => (i === index ? { ...b, ...patch } : b)), startsOn, filledThrough);
  if (copies.length) {
    const { error } = await supabase.from("plan_items").update(patch).in("id", copies.map((c) => c.id));
    if (error) throw new Error(error.message);
  }
  return true;
}
