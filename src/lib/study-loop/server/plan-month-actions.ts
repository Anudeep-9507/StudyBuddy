"use server";

import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { monthCells } from "../calendar";
import { addDays, localDate } from "../dates";
import { PLAN_REACH, type PlanMonth } from "../plan-days";
import { buildAgenda } from "../today";
import type { ActionResult } from "./actions";
import { loadRoutine, PLAN_DAYS } from "./daily-slot";
import { fillRoutine, PLAN_ITEM_COLUMNS, toPlanItems } from "./queries";
import { selectAll } from "./read";

/** The schedules of a month ("2026-12"), for the days Today doesn't already have. */
export async function loadPlanMonth(month: string): Promise<ActionResult<{ month: PlanMonth }>> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "That month isn\u2019t valid." };
  const days = monthCells(month).filter((d) => d !== null);
  const [first, last] = [days[0], days[days.length - 1]];
  try {
    const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
    const timeZone = viewer.timezone || "UTC";
    const today = localDate(new Date(), timeZone);
    const reach = addDays(today, PLAN_REACH);
    // As on Today: the slots that repeat daily are laid onto the days about to be shown.
    if (last >= addDays(today, PLAN_DAYS) && first <= reach) await fillRoutine(supabase, today, last < reach ? last : reach);
    const [rows, before, routine] = await Promise.all([
      selectAll((from, to) => supabase.from("plan_items").select(PLAN_ITEM_COLUMNS).gte("plan_date", first).lte("plan_date", last).order("plan_date").order("id").range(from, to)),
      supabase.from("plan_items").select("plan_date").lt("plan_date", first).order("plan_date", { ascending: false }).limit(1).maybeSingle(),
      loadRoutine(supabase).catch(() => null),
    ]);
    if (before.error) throw new Error(before.error.message);
    const items = Map.groupBy(toPlanItems(rows, routine?.blocks ?? [], timeZone), (p) => p.planDate!);
    return {
      ok: true,
      month: { days: [...items].map(([date, day]) => ({ date, agenda: buildAgenda(day) })), before: before.data?.plan_date ?? null },
    };
  } catch (err) {
    console.warn("loading a month of the schedule failed:", err);
    return { ok: false, error: "The schedule didn\u2019t load. Check your connection and try again." };
  }
}
