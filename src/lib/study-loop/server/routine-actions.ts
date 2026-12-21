"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate, type ISODate } from "../dates";
import type { ActionResult } from "./actions";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function refreshPlan() {
  revalidatePath("/today");
  revalidatePath("/planner");
  refresh();
}

async function studentToday(): Promise<ISODate> {
  const viewer = await getViewer();
  return localDate(new Date(), viewer.timezone || "UTC");
}

/**
 * Repeats `from`'s blocks once, on the day after it. With `replace`, that day's planned blocks go first (done and
 * skipped ones stay); otherwise the copies go after them.
 */
export async function repeatNextDay(from: ISODate, replace: boolean): Promise<ActionResult<{ to: ISODate; count: number }>> {
  if (!DATE.test(from)) return { ok: false, error: SAVE_FAILED };
  const to = addDays(from, 1);
  if (from < (await studentToday())) return { ok: false, error: "Pick today or a later day to repeat." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_plan_day", { p_from: from, p_to: to, p_replace: replace });
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true, to, count: data ?? 0 };
}

/** Makes `from`'s blocks the daily routine, laid onto every day from tomorrow that has nothing planned yet. */
export async function repeatEveryDay(from: ISODate): Promise<ActionResult<{ count: number }>> {
  if (!DATE.test(from)) return { ok: false, error: SAVE_FAILED };
  const [supabase, today] = await Promise.all([createClient(), studentToday()]);
  const { data, error } = await supabase.rpc("set_routine", { p_from: from, p_today: today });
  if (error) return { ok: false, error: error.code === "22023" ? "That day has no blocks to repeat yet." : SAVE_FAILED };
  refreshPlan();
  return { ok: true, count: data ?? 0 };
}

/** Stops the daily routine. Its blocks still planned after today go; today and finished blocks stay. */
export async function stopRepeating(): Promise<ActionResult<object>> {
  const [supabase, today] = await Promise.all([createClient(), studentToday()]);
  const { error } = await supabase.rpc("stop_routine", { p_today: today });
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true };
}
