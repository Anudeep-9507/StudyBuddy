"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import type { RevisionOutcome } from "../ladder";
import { storedSegments, timerFromRow, type OpenSession } from "../session";
import { changeTimer, computeTimer, ranFullTime, slotTimer, techniqueLabel, type TimerChange, type TimerSession } from "../timer";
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

/** The topic's next revision, when it is due by `today`: what "How did it go?" asks about once the session ends. */
async function dueRevision(
  supabase: Awaited<ReturnType<typeof createClient>>,
  topicId: string | null,
  today: string,
): Promise<string | null> {
  if (!topicId) return null;
  const { data } = await supabase
    .from("revisions")
    .select("id, due_on")
    .eq("topic_id", topicId)
    .is("completed_at", null)
    .order("round")
    .limit(1)
    .maybeSingle();
  return data && data.due_on <= today ? data.id : null;
}

/**
 * Starts the timer for one of today's slots. Focus always belongs to a slot: the length, subject and topic are read
 * from it here, so a stale tab can't run a slot that is done, deleted or on another day.
 */
export async function startSession(
  planItemId: string,
): Promise<ActionResult<{ session: OpenSession; serverNow: number }>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data: slot, error: readError } = await supabase
    .from("plan_items")
    .select("id, title, kind, duration_minutes, subject_id, topic_id")
    .eq("id", planItemId)
    .eq("plan_date", today)
    .eq("status", "planned")
    .maybeSingle();
  if (readError) return fail(readError);
  if (!slot) {
    refreshStudyScreens();
    return { ok: false, error: "That slot isn\u2019t waiting on today\u2019s schedule any more. Pick another one." };
  }
  const segments = slotTimer({ kind: slot.kind, durationMinutes: slot.duration_minutes });
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({
      // The insert trigger recomputes local_date from started_at and the profile time zone.
      local_date: today,
      technique: "custom",
      segments: segments.map(({ kind, minutes }) => ({ kind, minutes })),
      subject_id: slot.subject_id,
      topic_id: slot.topic_id,
      plan_item_id: slot.id,
      revision_id: await dueRevision(supabase, slot.topic_id, today),
    })
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "23505") return { ok: false, error: "A session is already running. Finish it first." };
    return fail(error);
  }
  const session = await loadOpenSession(supabase);
  if (!session) return fail(null);
  await logActivity(supabase, {
    day: today,
    kind: "timer_started",
    planItemId: slot.id,
    title: slot.title,
    detail: techniqueLabel("custom", segments),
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
      return { day, kind: "timer_restarted", title: onBreak ? "Break restarted" : "Timer restarted", detail: onBreak ? null : "The clock started over, and the time on it doesn\u2019t count" };
    default:
      return { day, kind: "timer_extended", title: "Break made longer", detail: change === "extend-long" ? "Long break" : null };
  }
}

/**
 * Ends the session and stores the focus time, worked out on the server from the stored timestamps. A session
 * started from a plan slot marks that slot done, except a mandatory one that didn't get its full time: that stays
 * planned, and `unfinished` is its title. `revisionId` is the revision to ask about, when it is still open.
 */
export async function finishSession(
  sessionId: string,
): Promise<ActionResult<{ focusSeconds: number; revisionId: string | null; unfinished: string | null; slotDone: boolean }>> {
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("study_sessions")
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at, plan_item_id, revision_id")
    .eq("id", sessionId)
    .single();
  if (readError || !row) return fail(readError, "That session no longer exists. Refresh and try again.");
  if (row.ended_at) return { ok: true, focusSeconds: 0, revisionId: null, unfinished: null, slotDone: false };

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
  let unfinished: string | null = null;
  if (row.plan_item_id) {
    let mark = supabase
      .from("plan_items")
      .update({ status: "done", completed_at: new Date(now).toISOString() })
      .eq("id", row.plan_item_id)
      .eq("status", "planned");
    const full = ranFullTime(timer.segments, focusSeconds);
    if (!full) mark = mark.eq("mandatory", false);
    const done = await mark.select("title");
    slot = done.data?.[0]?.title ?? null;
    if (!slot && !full) {
      const left = await supabase
        .from("plan_items")
        .select("title")
        .eq("id", row.plan_item_id)
        .eq("status", "planned")
        .eq("mandatory", true)
        .maybeSingle();
      unfinished = left.data?.title ?? null;
    }
  }
  // It may have been ticked on another screen while the timer ran. A slot that isn't done is asked about next time.
  let revisionId: string | null = null;
  if (row.revision_id && !unfinished) {
    const open = await supabase.from("revisions").select("id").eq("id", row.revision_id).is("completed_at", null).maybeSingle();
    revisionId = open.data?.id ?? null;
  }
  const viewer = await getViewer();
  const minutes = Math.round(focusSeconds / 60);
  await logActivity(supabase, {
    day: localDate(new Date(now), viewer.timezone || "UTC"),
    kind: "timer_finished",
    planItemId: row.plan_item_id,
    title: slot ? `Finished ${slot}` : unfinished ? `Stopped ${unfinished} early` : "Session finished",
    detail: `${minutes ? `${lengthText(minutes)} logged` : "Under a minute logged"}${slot ? ", slot marked done" : unfinished ? ", mandatory slot not done yet" : ""}`,
  });
  refreshStudyScreens();
  return { ok: true, focusSeconds, revisionId, unfinished, slotDone: slot !== null };
}

// ----------------------------------------------------------------------------- plan slots

export async function setPlanItemStatus(
  planItemId: string,
  status: "planned" | "done" | "skipped",
): Promise<ActionResult<object>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  // A mandatory slot is done only when focus mode has run its full time (finishSession).
  const { data, error } = await supabase
    .from("plan_items")
    .update({ status, completed_at: status === "done" ? new Date().toISOString() : null })
    .eq("id", planItemId)
    .eq("mandatory", false)
    .select("title, plan_date");
  if (error) return fail(error);
  const item = data?.[0];
  if (!item) return { ok: false, error: "A mandatory slot is done only after its full time." };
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
    .select("plan_date, title, mandatory")
    .eq("id", planItemId)
    .single();
  if (readError || !row) return fail(readError, "That slot no longer exists. Refresh and try again.");
  const planDate = toDate ?? addDays(row.plan_date ?? today, 1);
  if (row.mandatory && row.plan_date && row.plan_date <= today && row.plan_date !== planDate) {
    return { ok: false, error: "This slot is mandatory, so it can\u2019t move to another day." };
  }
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
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data: updated, error } = await supabase
    .from("study_sessions")
    .update({ subject_id: subjectId, topic_id: topicId, revision_id: await dueRevision(supabase, topicId, today) })
    .eq("id", sessionId)
    .is("ended_at", null)
    .select("plan_item_id");
  if (error) return fail(error);
  const [subject, topic] = await Promise.all([
    subjectId ? supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle() : null,
    topicId ? supabase.from("topics").select("name").eq("id", topicId).maybeSingle() : null,
  ]);
  const names = [subject?.data?.name, topic?.data?.name].filter(Boolean).join(" \u00b7 ");
  await logActivity(supabase, {
    day: today,
    kind: "timer_focus_changed",
    planItemId: updated?.[0]?.plan_item_id ?? null,
    title: names ? `Switched focus to ${names}` : "Cleared the subject",
  });
  refresh();
  return { ok: true };
}
