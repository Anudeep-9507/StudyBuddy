import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { daysBetween, shortTime, weekdayShort } from "../dates";

/** What changed, as stored in activity_log.kind. */
export type ActivityKind =
  | "block_added"
  | "block_edited"
  | "block_moved"
  | "block_reordered"
  | "block_deleted"
  | "block_done"
  | "block_skipped"
  | "timer_started"
  | "timer_break"
  | "timer_resumed"
  | "timer_extended"
  | "timer_restarted"
  | "timer_break_set"
  | "timer_focus_changed"
  | "timer_finished"
  | "goal_changed";

export interface ActivityEntry {
  /** The local day the change is about. */
  day: string;
  kind: ActivityKind;
  title: string;
  detail?: string | null;
  /** The plan slot the line is about, so the slot can show its own timeline. */
  planItemId?: string | null;
}

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Adds rows to the history. Best effort: a change that saved is never reported as failed because its history
 * line didn't, so errors are logged on the server and swallowed.
 */
export async function logActivity(supabase: Client, entries: ActivityEntry | ActivityEntry[]): Promise<void> {
  const rows = (Array.isArray(entries) ? entries : [entries]).map((e) => ({
    day: e.day,
    kind: e.kind,
    title: e.title.trim().slice(0, 300) || "Untitled",
    detail: e.detail ? e.detail.slice(0, 300) : null,
    plan_item_id: e.planItemId ?? null,
  }));
  if (!rows.length) return;
  try {
    const { error } = await supabase.from("activity_log").insert(rows);
    if (error) console.warn("activity_log insert failed:", error.message);
  } catch (err) {
    console.warn("activity_log insert failed:", err);
  }
}

/** "50 min", "1 h 05 min": a slot length in a history line. */
export function lengthText(minutes: number | null | undefined): string | null {
  if (!minutes) return null;
  if (minutes < 60) return `${minutes} min`;
  const m = minutes % 60;
  return m ? `${Math.floor(minutes / 60)} h ${String(m).padStart(2, "0")} min` : `${minutes / 60} h`;
}

/** "today", "tomorrow", "yesterday" or "Tue 23". */
export function dayText(d: string, today: string): string {
  const n = daysBetween(today, d);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return `${weekdayShort(d)} ${Number(d.slice(8))}`;
}

/** "9:30 AM" from a stored "09:30:00". */
export function timeText(t: string | null | undefined): string | null {
  return t ? shortTime(t) : null;
}
