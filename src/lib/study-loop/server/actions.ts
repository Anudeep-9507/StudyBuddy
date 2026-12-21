"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import type { RevisionOutcome } from "../ladder";
import { storedSegments, timerFromRow, type OpenSession } from "../session";
import { changeTimer, computeTimer, type PlannedSegment, type Technique, type TimerChange, type TimerSession } from "../timer";
import { loadOpenSession } from "./queries";

/**
 * Server Actions for the study loop. Each one writes as the signed-in student (RLS applies), refreshes the
 * screens that show the result, and returns plain data for the Toast. Errors come back as { error } with copy
 * that says how to fix it, never as thrown exceptions, so the UI can roll back its optimistic update.
 */
export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };

const TRY_AGAIN = "That didn\u2019t save. Check your connection and try again.";

function fail(error: { message?: string; code?: string } | null, fallback = TRY_AGAIN): { ok: false; error: string } {
  // Our database functions raise messages written for students (SQLSTATE P0002, 23514, 22023, 42501).
  const ours = error?.code && ["P0002", "23514", "22023", "42501"].includes(error.code);
  return { ok: false, error: ours && error?.message ? error.message : fallback };
}

function refreshStudyScreens() {
  revalidatePath("/today");
  revalidatePath("/syllabus");
  revalidatePath("/revision");
  revalidatePath("/planner");
  refresh();
}

// ----------------------------------------------------------------------------- topics and revisions

export async function completeTopic(
  topicId: string,
): Promise<ActionResult<{ firstDueOn: string | null; rounds: number; alreadyStudied: boolean }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_topic", { p_topic_id: topicId });
  if (error || !data) return fail(error);
  const r = data as { first_due_on: string | null; rounds: number; already_studied: boolean };
  refreshStudyScreens();
  return { ok: true, firstDueOn: r.first_due_on, rounds: r.rounds, alreadyStudied: r.already_studied };
}

export async function undoCompleteTopic(topicId: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("uncomplete_topic", { p_topic_id: topicId });
  if (error) return fail(error);
  refreshStudyScreens();
  return { ok: true };
}

/** Marks a not-started topic in progress. No revisions are scheduled until it is marked done. */
export async function startTopic(topicId: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_topic", { p_topic_id: topicId });
  if (error) return fail(error);
  refreshStudyScreens();
  return { ok: true };
}

export async function completeRevision(
  revisionId: string,
  outcome: RevisionOutcome,
): Promise<ActionResult<{ round: number; totalRounds: number; nextRound: number | null; nextDueOn: string | null }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_revision", { p_revision_id: revisionId, p_outcome: outcome });
  if (error || !data) return fail(error);
  const r = data as { round: number; total_rounds: number; next_round: number | null; next_due_on: string | null };
  refreshStudyScreens();
  return { ok: true, round: r.round, totalRounds: r.total_rounds, nextRound: r.next_round, nextDueOn: r.next_due_on };
}

// ----------------------------------------------------------------------------- focus sessions

export interface StartSessionInput {
  technique: Technique;
  segments: PlannedSegment[];
  subjectId?: string | null;
  topicId?: string | null;
  planItemId?: string | null;
  revisionId?: string | null;
}

export async function startSession(
  input: StartSessionInput,
): Promise<ActionResult<{ session: OpenSession; serverNow: number }>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({
      // The insert trigger recomputes local_date from started_at and the profile time zone.
      local_date: localDate(new Date(), viewer.timezone || "UTC"),
      technique: input.technique,
      segments: input.segments.map(({ kind, minutes }) => ({ kind, minutes })),
      subject_id: input.subjectId ?? null,
      topic_id: input.topicId ?? null,
      plan_item_id: input.planItemId ?? null,
      revision_id: input.revisionId ?? null,
    })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "23505") return { ok: false, error: "A session is already running. Finish it first." };
    return fail(error);
  }
  const session = await loadOpenSession(supabase);
  if (!session) return fail(null);
  refresh();
  return { ok: true, session, serverNow: Date.now() };
}

/** Break, resume, extend or restart: applied to the stored timer, so every device agrees on the clock. */
export async function changeSessionTimer(
  sessionId: string,
  change: TimerChange,
): Promise<ActionResult<{ timer: TimerSession; serverNow: number }>> {
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("study_sessions")
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at")
    .eq("id", sessionId)
    .is("ended_at", null)
    .maybeSingle();
  if (readError) return fail(readError);
  if (!row) return { ok: false, error: "That session has already ended. Start a new one." };
  const now = Date.now();
  const timer = changeTimer(timerFromRow(row), change, now);
  const { data: saved, error } = await supabase
    .from("study_sessions")
    .update({
      segments: storedSegments(timer),
      paused_ms: Math.round(timer.pausedMs),
      paused_at: timer.pausedAt == null ? null : new Date(timer.pausedAt).toISOString(),
    })
    .eq("id", sessionId)
    .is("ended_at", null)
    .select("id")
    .maybeSingle();
  if (error) return fail(error);
  if (!saved) return { ok: false, error: "That session has already ended. Start a new one." };
  return { ok: true, timer, serverNow: now };
}

/**
 * Ends the session and stores the focus time, worked out on the server from the stored timestamps. A session
 * started from a plan block marks that block done.
 */
export async function finishSession(
  sessionId: string,
): Promise<ActionResult<{ focusSeconds: number; revisionId: string | null; planItemId: string | null }>> {
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("study_sessions")
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at, plan_item_id, revision_id")
    .eq("id", sessionId)
    .single();
  if (readError || !row) return fail(readError, "That session no longer exists. Refresh and try again.");
  if (row.ended_at) return { ok: true, focusSeconds: 0, revisionId: row.revision_id, planItemId: row.plan_item_id };

  const now = Date.now();
  const timer = timerFromRow(row);
  const view = computeTimer(timer, now);
  const pausedMs = timer.pausedAt != null ? timer.pausedMs + Math.max(0, now - timer.pausedAt) : timer.pausedMs;
  const focusSeconds = Math.min(86_400, view.focusSeconds);

  const { error } = await supabase
    .from("study_sessions")
    .update({
      ended_at: new Date(now).toISOString(),
      paused_at: null,
      paused_ms: pausedMs,
      focus_seconds: focusSeconds,
    })
    .eq("id", sessionId)
    .is("ended_at", null);
  if (error) return fail(error);

  if (row.plan_item_id) {
    await supabase
      .from("plan_items")
      .update({ status: "done", completed_at: new Date(now).toISOString() })
      .eq("id", row.plan_item_id)
      .eq("status", "planned");
  }
  refreshStudyScreens();
  return { ok: true, focusSeconds, revisionId: row.revision_id, planItemId: row.plan_item_id };
}

// ----------------------------------------------------------------------------- plan blocks

export async function setPlanItemStatus(
  planItemId: string,
  status: "planned" | "done" | "skipped",
): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("plan_items")
    .update({ status, completed_at: status === "done" ? new Date().toISOString() : null })
    .eq("id", planItemId);
  if (error) return fail(error);
  refreshStudyScreens();
  return { ok: true };
}

/** "Later": moves a block to tomorrow at the same time. Undo moves it back to `toDate`. */
export async function movePlanItem(
  planItemId: string,
  toDate?: string,
): Promise<ActionResult<{ planDate: string; fromDate: string | null }>> {
  const supabase = await createClient();
  const viewer = await getViewer();
  const today = localDate(new Date(), viewer.timezone);
  const { data: row, error: readError } = await supabase
    .from("plan_items")
    .select("plan_date")
    .eq("id", planItemId)
    .single();
  if (readError || !row) return fail(readError, "That block no longer exists. Refresh and try again.");
  const planDate = toDate ?? addDays(row.plan_date ?? today, 1);
  const { error } = await supabase.from("plan_items").update({ plan_date: planDate }).eq("id", planItemId);
  if (error) return fail(error);
  refreshStudyScreens();
  return { ok: true, planDate, fromDate: row.plan_date };
}

/** Changes what the running session is about, without stopping the clock. */
export async function updateSessionFocus(
  sessionId: string,
  subjectId: string | null,
  topicId: string | null,
): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("study_sessions")
    .update({ subject_id: subjectId, topic_id: topicId })
    .eq("id", sessionId)
    .is("ended_at", null);
  if (error) return fail(error);
  refresh();
  return { ok: true };
}
