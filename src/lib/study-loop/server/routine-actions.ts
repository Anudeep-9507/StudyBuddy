"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { planRepeat } from "../daily";
import { addDays, localDate, type ISODate } from "../dates";
import { PLAN_REACH } from "../plan-days";
import { dayText, lengthText, logActivity, timeText } from "./activity";
import type { ActionResult } from "./actions";
import { loadRoutine } from "./daily-slot";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function refreshPlan() {
  revalidatePath("/today");
  revalidatePath("/calendar");
  refresh();
}

async function studentToday(): Promise<ISODate> {
  const viewer = await getViewer();
  return localDate(new Date(), viewer.timezone || "UTC");
}

const REPEAT_COLUMNS = "id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, mandatory, position, status";

export interface Repeated {
  to: ISODate;
  /** How many slots were added, and how many of those got a later time because theirs was taken. */
  count: number;
  moved: number;
  /** How many planned slots they replaced. */
  replaced: number;
  /** How many found no free time that day and were left out. */
  noRoom: number;
}

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Lays `from`'s slots onto `to`, around what stays there (see planRepeat): slots that repeat daily and are already on
 * that day keep their place. With `replace`, its other planned slots go. With `optional`, none of the copies is mandatory.
 */
async function layDay(supabase: Client, from: ISODate, to: ISODate, { replace = false, optional = false }: { replace?: boolean; optional?: boolean }) {
  const { data, error } = await supabase.from("plan_items").select(REPEAT_COLUMNS).in("plan_date", [from, to]);
  if (error) return null;
  let routine: Awaited<ReturnType<typeof loadRoutine>>;
  try {
    routine = await loadRoutine(supabase);
  } catch {
    return null;
  }
  const there = data.filter((s) => s.plan_date === to);
  const plan = planRepeat(data.filter((s) => s.plan_date === from), there, routine?.blocks ?? [], replace);

  // Added before the old ones go, so a failure halfway never leaves the day empty.
  const last = Math.max(0, ...there.map((s) => s.position));
  let added: { id: string; title: string; start_time: string | null; duration_minutes: number | null }[] = [];
  if (plan.copies.length) {
    const rows = plan.copies.map(({ slot, startTime, daily }, i) => {
      const { kind, title, note, duration_minutes, subject_id, topic_id, mandatory } = slot;
      return { kind, title, note, plan_date: to, start_time: startTime, duration_minutes, subject_id, topic_id, mandatory: mandatory && !optional, from_routine: daily, position: last + i + 1 };
    });
    const res = await supabase.from("plan_items").insert(rows).select("id, title, start_time, duration_minutes");
    if (res.error) return null;
    added = res.data;
  }
  if (plan.remove.length) {
    const gone = await supabase.from("plan_items").delete().in("id", plan.remove).eq("status", "planned");
    if (gone.error) {
      if (added.length) await supabase.from("plan_items").delete().in("id", added.map((s) => s.id));
      return null;
    }
  }
  return { added, moved: plan.moved, replaced: plan.remove.length, noRoom: plan.noRoom };
}

/**
 * Repeats `from`'s slots once, on the day after it (see layDay). With `replace`, that day's other planned slots go,
 * mandatory or not, since a mandatory slot is only locked on its own day and this one is still ahead.
 */
export async function repeatNextDay(from: ISODate, replace: boolean): Promise<ActionResult<Repeated>> {
  if (!DATE.test(from)) return { ok: false, error: SAVE_FAILED };
  const to = addDays(from, 1);
  if (from < (await studentToday())) return { ok: false, error: "Pick today or a later day to repeat." };
  const laid = await layDay(await createClient(), from, to, { replace });
  if (!laid) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  const { added, ...rest } = laid;
  return { ok: true, to, count: added.length, ...rest };
}

/**
 * Copies `from`'s schedule to `to`, a day without slots: today or up to PLAN_REACH days ahead. The slots keep their
 * times and start as planned. On today they come over as optional, since a mandatory one would be locked at once.
 * Returns the new slots' ids, for undoing it.
 */
export async function copySchedule(from: ISODate, to: ISODate): Promise<ActionResult<{ ids: string[] }>> {
  if (!DATE.test(from) || !DATE.test(to) || from === to) return { ok: false, error: SAVE_FAILED };
  const today = await studentToday();
  if (to < today) return { ok: false, error: "That day is over. Pick today or a later day." };
  if (to > addDays(today, PLAN_REACH)) return { ok: false, error: `Pick a day in the next ${PLAN_REACH} days.` };
  const supabase = await createClient();
  const laid = await layDay(supabase, from, to, { optional: to === today });
  if (!laid) return { ok: false, error: SAVE_FAILED };
  await logActivity(
    supabase,
    laid.added.map((s) => ({
      day: to,
      kind: "block_added" as const,
      title: s.title,
      detail: [timeText(s.start_time), lengthText(s.duration_minutes), `copied from ${dayText(from, today)}`].filter(Boolean).join(" \u00b7 "),
      planItemId: s.id,
    })),
  );
  refreshPlan();
  return { ok: true, ids: laid.added.map((s) => s.id) };
}

/** Takes copied slots off again. The ones started or done since stay. Returns how many stayed. */
export async function undoCopy(ids: string[]): Promise<ActionResult<{ kept: number }>> {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) return { ok: false, error: SAVE_FAILED };
  const [supabase, today] = await Promise.all([createClient(), studentToday()]);
  const started = await supabase.from("study_sessions").select("plan_item_id").in("plan_item_id", ids);
  if (started.error) return { ok: false, error: SAVE_FAILED };
  const used = new Set(started.data.map((s) => s.plan_item_id));
  const { data, error } = await supabase
    .from("plan_items")
    .delete()
    .in("id", ids.filter((id) => !used.has(id)))
    .eq("status", "planned")
    .select("id, title, plan_date");
  if (error) return { ok: false, error: SAVE_FAILED };
  await logActivity(supabase, data.map((s) => ({ day: s.plan_date ?? today, kind: "block_deleted" as const, title: s.title, planItemId: s.id })));
  refreshPlan();
  return { ok: true, kept: ids.length - data.length };
}

/** Makes `from`'s slots the daily routine, laid onto every day from tomorrow that has nothing planned yet. */
export async function repeatEveryDay(from: ISODate): Promise<ActionResult<{ count: number }>> {
  if (!DATE.test(from)) return { ok: false, error: SAVE_FAILED };
  const [supabase, today] = await Promise.all([createClient(), studentToday()]);
  const { data, error } = await supabase.rpc("set_routine", { p_from: from, p_today: today });
  if (error) return { ok: false, error: error.code === "22023" ? "That day has no slots to repeat yet." : SAVE_FAILED };
  refreshPlan();
  return { ok: true, count: data ?? 0 };
}

/** Stops the daily routine. Its slots still planned after today go; today and finished slots stay. */
export async function stopRepeating(): Promise<ActionResult<object>> {
  const [supabase, today] = await Promise.all([createClient(), studentToday()]);
  const { error } = await supabase.rpc("stop_routine", { p_today: today });
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true };
}
