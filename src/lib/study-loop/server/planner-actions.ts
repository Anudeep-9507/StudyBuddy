"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import type { ActionResult } from "./actions";
import { reorderBlocks, sortItems } from "../today";
import { selectAll } from "./read";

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
  // A new block without a time goes after the others that have none.
  let position: number | undefined;
  if (!id && input.planDate) {
    const last = await supabase
      .from("plan_items")
      .select("position")
      .eq("plan_date", input.planDate)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last.error) return { ok: false, error: SAVE_FAILED };
    position = (last.data?.position ?? 0) + 1;
  }
  const row = {
    ...(position === undefined ? {} : { position }),
    kind: input.kind,
    title: input.title.trim(),
    note: input.note?.trim() || null,
    plan_date: input.planDate,
    start_time: input.planDate ? input.startTime || null : null,
    duration_minutes: input.durationMinutes || null,
    subject_id: input.subjectId || null,
    topic_id: input.topicId || null,
    // Left alone unless the form has a deadline field, so editing a block can't drop one.
    ...(input.dueLocal === undefined ? {} : { due_at: dueAt }),
  };
  const res = id
    ? await supabase.from("plan_items").update(row).eq("id", id).select("id").single()
    : await supabase.from("plan_items").insert(row).select("id").single();
  if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true, id: res.data.id };
}

/** Puts a day's blocks in a new order. `ids` lists every block of the day; times follow the order (see reorderBlocks). */
export async function reorderPlanItems(day: string, ids: string[]): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_items")
    .select("id, kind, title, start_time, duration_minutes, position")
    .eq("plan_date", day);
  if (error) return { ok: false, error: SAVE_FAILED };
  const rows = new Map(data.map((r) => [r.id, r]));
  if (rows.size !== ids.length || new Set(ids).size !== ids.length || ids.some((id) => !rows.has(id))) {
    refreshPlan();
    return { ok: false, error: "Your plan changed somewhere else. Try moving it again." };
  }
  const before = data
    .map((r) => ({ id: r.id, startTime: r.start_time, durationMinutes: r.duration_minutes, position: r.position }))
    .sort(sortItems);
  // One upsert, so the whole order saves or none of it does. Kind and title are only there because inserts need them.
  const saved = await supabase.from("plan_items").upsert(
    reorderBlocks(before, ids).map((b) => {
      const { kind, title } = rows.get(b.id)!;
      return { id: b.id, kind, title, plan_date: day, start_time: b.startTime, position: b.position };
    }),
    { onConflict: "id" },
  );
  if (saved.error) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true };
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

/**
 * The usual daily goal, from today on. Past days without a goal of their own are judged by the profile's goal, so
 * they are first pinned to the old one: changing the goal must not rewrite the streak.
 */
export async function setUsualGoal(minutes: number): Promise<ActionResult<object>> {
  const goal = Math.round(minutes);
  if (!Number.isFinite(goal) || goal < 1 || goal > 1440) return { ok: false, error: "Pick a goal between 1 minute and 24 hours." };
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  let past: { day: string | null; goal_minutes: number | null }[];
  try {
    past = await selectAll((from, to) =>
      supabase.from("daily_progress").select("day, goal_minutes").lt("day", today).order("day").range(from, to),
    );
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
  const pins = past.flatMap((d) =>
    d.day && d.goal_minutes != null ? [{ user_id: viewer.id, day: d.day, goal_minutes: Number(d.goal_minutes) }] : [],
  );
  if (pins.length) {
    const { error } = await supabase.from("daily_targets").upsert(pins, { onConflict: "user_id,day", ignoreDuplicates: true });
    if (error) return { ok: false, error: SAVE_FAILED };
  }

  const profile = await supabase.from("profiles").update({ daily_goal_minutes: goal }).eq("id", viewer.id).select("id").single();
  if (profile.error) return { ok: false, error: SAVE_FAILED };
  // A goal set just for today would hide the new one.
  const own = await supabase.from("daily_targets").delete().eq("day", today);
  if (own.error) return { ok: false, error: SAVE_FAILED };
  refreshPlan();
  return { ok: true };
}
