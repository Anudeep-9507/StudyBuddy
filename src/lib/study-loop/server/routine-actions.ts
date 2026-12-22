"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { planRepeat } from "../daily";
import { addDays, localDate, type ISODate } from "../dates";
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

/**
 * Repeats `from`'s slots once, on the day after it, around what stays there (see planRepeat): slots that repeat daily
 * are already on that day and keep their place. With `replace`, its other planned slots go, mandatory or not, since a
 * mandatory slot is only locked on its own day and this one is still ahead.
 */
export async function repeatNextDay(from: ISODate, replace: boolean): Promise<ActionResult<Repeated>> {
  if (!DATE.test(from)) return { ok: false, error: SAVE_FAILED };
  const to = addDays(from, 1);
  if (from < (await studentToday())) return { ok: false, error: "Pick today or a later day to repeat." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("plan_items").select(REPEAT_COLUMNS).in("plan_date", [from, to]);
  if (error) return { ok: false, error: SAVE_FAILED };
  let routine: Awaited<ReturnType<typeof loadRoutine>>;
  try {
    routine = await loadRoutine(supabase);
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
  const there = data.filter((s) => s.plan_date === to);
  const plan = planRepeat(data.filter((s) => s.plan_date === from), there, routine?.blocks ?? [], replace);

  // Added before the old ones go, so a failure halfway never leaves the day empty.
  const last = Math.max(0, ...there.map((s) => s.position));
  let added: string[] = [];
  if (plan.copies.length) {
    const rows = plan.copies.map(({ slot, startTime, daily }, i) => {
      const { kind, title, note, duration_minutes, subject_id, topic_id, mandatory } = slot;
      return { kind, title, note, plan_date: to, start_time: startTime, duration_minutes, subject_id, topic_id, mandatory, from_routine: daily, position: last + i + 1 };
    });
    const res = await supabase.from("plan_items").insert(rows).select("id");
    if (res.error) return { ok: false, error: SAVE_FAILED };
    added = res.data.map((s) => s.id);
  }
  if (plan.remove.length) {
    const gone = await supabase.from("plan_items").delete().in("id", plan.remove).eq("status", "planned");
    if (gone.error) {
      if (added.length) await supabase.from("plan_items").delete().in("id", added);
      return { ok: false, error: SAVE_FAILED };
    }
  }
  refreshPlan();
  return { ok: true, to, count: added.length, moved: plan.moved, replaced: plan.remove.length, noRoom: plan.noRoom };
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
