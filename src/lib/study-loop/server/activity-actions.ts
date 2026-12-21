"use server";

import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";
import type { ActivityKind } from "./activity";

export interface HistoryLine {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string | null;
  /** The local day the line is about. */
  day: string;
  /** ISO timestamp. */
  at: string;
}

const MISSING_TABLE = ["42P01", "42703", "PGRST205", "PGRST204"];
const LOAD_FAILED = "The history didn\u2019t load. Check your connection and try again.";

type Row = { id: string; kind: string; title: string; detail: string | null; day: string; created_at: string };
const toLine = (r: Row): HistoryLine => ({ id: r.id, kind: r.kind as ActivityKind, title: r.title, detail: r.detail, day: r.day, at: r.created_at });

const HISTORY_LIMIT = 200;

/** A day's history of schedule and timer changes, newest first. */
export async function loadDayHistory(day: string): Promise<ActionResult<{ lines: HistoryLine[] }>> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: "That day isn\u2019t valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activity_log")
    .select("id, kind, title, detail, day, created_at")
    .eq("day", day)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) {
    // Before the history table exists, show an empty history rather than an error.
    if (MISSING_TABLE.includes(error.code)) return { ok: true, lines: [] };
    return { ok: false, error: LOAD_FAILED };
  }
  return { ok: true, lines: data.map(toLine) };
}

/**
 * Everything that happened to one plan block, on any day, newest first: when it was added, each edit, move and
 * reorder, the timer runs started from it, and when it was finished, skipped or deleted.
 */
export async function loadBlockHistory(planItemId: string): Promise<ActionResult<{ lines: HistoryLine[] }>> {
  if (!/^[0-9a-f-]{36}$/i.test(planItemId)) return { ok: false, error: "That block isn\u2019t valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activity_log")
    .select("id, kind, title, detail, day, created_at")
    .eq("plan_item_id", planItemId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) {
    if (MISSING_TABLE.includes(error.code)) return { ok: true, lines: [] };
    return { ok: false, error: LOAD_FAILED };
  }
  // A move to another day is logged on both days; the block's own story needs only "Moved to ...".
  return { ok: true, lines: data.filter((r) => !(r.kind === "block_moved" && r.detail?.startsWith("Moved here"))).map(toLine) };
}
