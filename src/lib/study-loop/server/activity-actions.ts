"use server";

import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";
import type { ActivityKind } from "./activity";

export interface HistoryLine {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string | null;
  /** ISO timestamp. */
  at: string;
}

const HISTORY_LIMIT = 200;

/** A day's history of schedule and timer changes, newest first. */
export async function loadDayHistory(day: string): Promise<ActionResult<{ lines: HistoryLine[] }>> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: "That day isn\u2019t valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("activity_log")
    .select("id, kind, title, detail, created_at")
    .eq("day", day)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) {
    // Before the history table exists, show an empty history rather than an error.
    if (error.code === "42P01" || error.code === "PGRST205") return { ok: true, lines: [] };
    return { ok: false, error: "The history didn\u2019t load. Check your connection and try again." };
  }
  return {
    ok: true,
    lines: data.map((r) => ({ id: r.id, kind: r.kind as ActivityKind, title: r.title, detail: r.detail, at: r.created_at })),
  };
}
