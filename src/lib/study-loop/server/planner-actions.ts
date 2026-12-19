"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

function refreshPlan() {
  revalidatePath("/today");
  refresh();
}

export interface BlockInput {
  kind: "session" | "task" | "break";
  title: string;
  note?: string;
  planDate: string | null;
  startTime?: string | null;
  durationMinutes?: number | null;
  subjectId?: string | null;
  topicId?: string | null;
  /** Local "YYYY-MM-DDTHH:MM" in the student's zone, for to-dos with a deadline. */
  dueLocal?: string | null;
}

/** Turns a local date-time in `timeZone` into a UTC ISO string. */
function zonedToUTC(local: string, timeZone: string): string {
  const asUTC = new Date(`${local}:00Z`);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(asUTC);
  const p: Record<string, string> = {};
  for (const { type, value } of parts) p[type] = value;
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(asUTC.getTime() - (shown - asUTC.getTime())).toISOString();
}

function validate(input: BlockInput): string | null {
  const title = input.title.trim();
  if (!title) return "Give it a title.";
  if (title.length > 200) return "Keep the title under 200 characters.";
  if (input.note && input.note.length > 140) return "Keep the note under 140 characters.";
  if (input.durationMinutes != null && (input.durationMinutes < 1 || input.durationMinutes > 720))
    return "Pick a length between 1 minute and 12 hours.";
  if (input.kind !== "task" && !input.planDate) return "Pick a day for this block.";
  return null;
}

export async function savePlanItem(input: BlockInput, id?: string): Promise<ActionResult<{ id: string }>> {
  const problem = validate(input);
  if (problem) return { ok: false, error: problem };
  const supabase = await createClient();
  let dueAt: string | null = null;
  if (input.dueLocal) {
    const viewer = await getViewer();
    dueAt = zonedToUTC(input.dueLocal, viewer.timezone || "UTC");
  }
  const row = {
    kind: input.kind,
    title: input.title.trim(),
    note: input.note?.trim() || null,
    plan_date: input.planDate,
    start_time: input.planDate ? input.startTime || null : null,
    duration_minutes: input.durationMinutes || null,
    subject_id: input.subjectId || null,
    topic_id: input.topicId || null,
    due_at: dueAt,
  };
  const res = id
    ? await supabase.from("plan_items").update(row).eq("id", id).select("id").single()
    : await supabase.from("plan_items").insert(row).select("id").single();
  if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true, id: res.data.id };
}

export async function deletePlanItem(id: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase.from("plan_items").delete().eq("id", id);
  if (error) return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  refreshPlan();
  return { ok: true };
}

/** A goal for one day; null goes back to the usual daily goal. */
export async function setDayGoal(day: string, minutes: number | null): Promise<ActionResult<object>> {
  const supabase = await createClient();
  if (minutes == null) {
    const { error } = await supabase.from("daily_targets").delete().eq("day", day);
    if (error) return { ok: false, error: SAVE_FAILED };
  } else {
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return { ok: false, error: "Pick a goal between 0 and 24 hours." };
    const viewer = await getViewer();
    const { error } = await supabase
      .from("daily_targets")
      .upsert({ user_id: viewer.id, day, goal_minutes: Math.round(minutes) }, { onConflict: "user_id,day" });
    if (error) return { ok: false, error: SAVE_FAILED };
  }
  refreshPlan();
  return { ok: true };
}
