"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import type { RevisionOutcome } from "../ladder";
import { storedSegments, timerFromRow, type OpenSession } from "../session";
import { changeTimer, computeTimer, techniqueLabel, type PlannedSegment, type Technique, type TimerChange, type TimerSession } from "../timer";
import { dayText, lengthText, logActivity, type ActivityEntry } from "./activity";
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
  revalidatePath("/calendar");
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
  let slot: string | null = null;
  if (input.planItemId) {
    const p = await supabase.from("plan_items").select("title").eq("id", input.planItemId).maybeSingle();
    slot = p.data?.title ?? null;
  }
  await logActivity(supabase, {
    day: localDate(new Date(), viewer.timezone || "UTC"),
    kind: "timer_started",
    planItemId: input.planItemId ?? null,
    title: slot ?? ([session.subject, session.topic].filter(Boolean).join(" \u00b7 ") || "Focus session"),
    detail: `${input.revisionId ? "Revision, " : ""}${techniqueLabel(input.technique, input.segments)}`,
  });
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
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at, plan_item_id")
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
  const viewer = await getViewer();
  await logActivity(supabase, {
    ...timerLine(change, row.paused_at != null, localDate(new Date(now), viewer.timezone || "UTC")),
    planItemId: row.plan_item_id,
  });
  // The shell follows the timer too: the bell, and the page turning red on a break.
  refresh();
  return { ok: true, timer, serverNow: now };
}

/** The history line for a timer change. `onBreak`: the timer was paused for a break before the change. */
function timerLine(change: TimerChange, onBreak: boolean, day: string): ActivityEntry {
  if (typeof change !== "string") {
    const minutes = (change as { breakMinutes?: number }).breakMinutes;
    return { day, kind: "timer_break_set", title: minutes ? `Break set to ${lengthText(minutes)}` : "Break length changed" };
  }
  switch (change) {
    case "break":
      return { day, kind: "timer_break", title: "Took a break" };
    case "resume":
      return { day, kind: "timer_resumed", title: "Back to focus" };
    case "restart":
      return { day, kind: "timer_restarted", title: onBreak ? "Break restarted" : "Timer restarted", detail: onBreak ? null : "The clock started over" };
    default:
      return { day, kind: "timer_extended", title: "Break made longer", detail: change === "extend-long" ? "Long break" : null };
  }
}

/**
 * Ends the session and stores the focus time, worked out on the server from the stored timestamps. A session
 * started from a plan slot marks that slot done.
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

  let slot: string | null = null;
  if (row.plan_item_id) {
    const done = await supabase
      .from("plan_items")
      .update({ status: "done", completed_at: new Date(now).toISOString() })
      .eq("id", row.plan_item_id)
      .eq("status", "planned")
      .select("title");
    slot = done.data?.[0]?.title ?? null;
  }
  const viewer = await getViewer();
  const minutes = Math.round(focusSeconds / 60);
  await logActivity(supabase, {
    day: localDate(new Date(now), viewer.timezone || "UTC"),
    kind: "timer_finished",
    planItemId: row.plan_item_id,
    title: slot ? `Finished ${slot}` : "Session finished",
    detail: `${minutes ? `${lengthText(minutes)} logged` : "Under a minute logged"}${slot ? ", slot marked done" : ""}`,
  });
  refreshStudyScreens();
  return { ok: true, focusSeconds, revisionId: row.revision_id, planItemId: row.plan_item_id };
}

// ----------------------------------------------------------------------------- plan slots

export async function setPlanItemStatus(
  planItemId: string,
  status: "planned" | "done" | "skipped",
): Promise<ActionResult<object>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const { data, error } = await supabase
    .from("plan_items")
    .update({ status, completed_at: status === "done" ? new Date().toISOString() : null })
    .eq("id", planItemId)
    .select("title, plan_date");
  if (error) return fail(error);
  const item = data?.[0];
  if (item) {
    await logActivity(supabase, {
      day: item.plan_date ?? localDate(new Date(), viewer.timezone || "UTC"),
      kind: status === "skipped" ? "block_skipped" : status === "done" ? "block_done" : "block_edited",
      title: item.title,
      planItemId,
      detail: status === "planned" ? "Back to planned" : null,
    });
  }
  refreshStudyScreens();
  return { ok: true };
}

/** "Later": moves a slot to tomorrow at the same time. Undo moves it back to `toDate`. */
export async function movePlanItem(
  planItemId: string,
  toDate?: string,
): Promise<ActionResult<{ planDate: string; fromDate: string | null }>> {
  const supabase = await createClient();
  const viewer = await getViewer();
  const today = localDate(new Date(), viewer.timezone);
  const { data: row, error: readError } = await supabase
    .from("plan_items")
    .select("plan_date, title")
    .eq("id", planItemId)
    .single();
  if (readError || !row) return fail(readError, "That slot no longer exists. Refresh and try again.");
  const planDate = toDate ?? addDays(row.plan_date ?? today, 1);
  const { error } = await supabase.from("plan_items").update({ plan_date: planDate }).eq("id", planItemId);
  if (error) return fail(error);
  const fromDay = row.plan_date ?? today;
  if (fromDay !== planDate) {
    await logActivity(supabase, [
      { day: planDate, kind: "block_moved", title: row.title, detail: `Moved here from ${dayText(fromDay, today)}`, planItemId },
      { day: fromDay, kind: "block_moved", title: row.title, detail: `Moved to ${dayText(planDate, today)}`, planItemId },
    ]);
  }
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
  const { data: updated, error } = await supabase
    .from("study_sessions")
    .update({ subject_id: subjectId, topic_id: topicId })
    .eq("id", sessionId)
    .is("ended_at", null)
    .select("plan_item_id");
  if (error) return fail(error);
  const [viewer, subject, topic] = await Promise.all([
    getViewer(),
    subjectId ? supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle() : null,
    topicId ? supabase.from("topics").select("name").eq("id", topicId).maybeSingle() : null,
  ]);
  const names = [subject?.data?.name, topic?.data?.name].filter(Boolean).join(" \u00b7 ");
  await logActivity(supabase, {
    day: localDate(new Date(), viewer.timezone || "UTC"),
    kind: "timer_focus_changed",
    planItemId: updated?.[0]?.plan_item_id ?? null,
    title: names ? `Switched focus to ${names}` : "Cleared the subject",
  });
  refresh();
  return { ok: true };
}
