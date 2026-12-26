"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import type { RevisionOutcome } from "../ladder";
import { storedSegments, timerFromRow, type OpenSession } from "../session";
import { changeTimer, computeTimer, elapsedMs, isBreakSlot, plannedFocusSeconds, ranFullTime, slotTimer, techniqueLabel, type TimerChange, type TimerSession } from "../timer";
import { passedBreaks } from "../today";
import { lengthText, logActivity, type ActivityEntry } from "./activity";
import { dueRevision, loadOpenSession } from "./queries";

/**
 * Server Actions for the study loop. Each one writes as the signed-in student (RLS applies), refreshes the
 * screens that show the result, and returns plain data for the Toast. Errors come back as { error } with copy
 * that says how to fix it, never as thrown exceptions, so the UI can roll back its optimistic update.
 */
export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string };
/** A change to a running session. `ended`: it was finished already, in another tab or on another device. */
export type SessionResult<T> = ({ ok: true } & T) | { ok: false; error: string; ended?: true };

const ALREADY_ENDED = { ok: false, error: "That session has already ended. Start a new one.", ended: true } as const;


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
    title: `Started ${slot.title}`,
    detail: techniqueLabel("custom", segments),
  });
  if (slot.kind !== "break" && (await skipPassedBreaks(supabase, slot.id, today))) refreshStudyScreens();
  else refresh();
  return { ok: true, session, serverNow: Date.now() };
}

/**
 * Marks the breaks waiting right before a study slot as skipped once that slot is started instead, so they don't come up
 * again after it. Best effort: the timer is running already. Returns whether there were any.
 */
async function skipPassedBreaks(supabase: Awaited<ReturnType<typeof createClient>>, slotId: string, today: string): Promise<boolean> {
  const { data } = await supabase.from("plan_items").select("id, title, kind, status, start_time, position").eq("plan_date", today).eq("status", "planned");
  const passed = passedBreaks(
    (data ?? []).map((s) => ({ id: s.id, kind: s.kind as "session" | "task" | "break", status: "planned" as const, startTime: s.start_time, position: s.position })),
    slotId,
  );
  if (!passed.length) return false;
  const { data: skipped } = await supabase.from("plan_items").update({ status: "skipped" }).in("id", passed).eq("status", "planned").select("id, title");
  if (!skipped?.length) return false;
  await logActivity(
    supabase,
    skipped.map((s) => ({ day: today, kind: "block_skipped" as const, title: s.title, detail: "The next slot was started instead", planItemId: s.id })),
  );
  return true;
}

/** The longest a slot can be. The database says the same. */
const MAX_SLOT_MINUTES = 720;
/** How far the clocks of a browser and the server may differ when a timer runs out. */
const RAN_OUT_SLACK_MS = 5000;
/** The most a finished slot can be stretched by at once, in minutes. */
const MAX_EXTRA_MINUTES = 120;

/**
 * Keeps going on a slot that was just finished: the slot gets `minutes` longer and a focus run of that many minutes
 * starts on it. The slot stays done; the extra time counts towards the day's goal.
 */
export async function extendSlot(
  planItemId: string,
  minutes: number,
): Promise<ActionResult<{ session: OpenSession; serverNow: number }>> {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_EXTRA_MINUTES)
    return { ok: false, error: `Pick between 1 and ${MAX_EXTRA_MINUTES} minutes.` };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data: slot, error: readError } = await supabase
    .from("plan_items")
    .select("id, title, kind, duration_minutes, subject_id, topic_id")
    .eq("id", planItemId)
    .eq("plan_date", today)
    .eq("status", "done")
    .maybeSingle();
  if (readError) return fail(readError);
  if (!slot || slot.kind === "break") {
    refreshStudyScreens();
    return { ok: false, error: "That slot isn’t one of today’s finished slots any more." };
  }
  const length = Math.min(MAX_SLOT_MINUTES, (slot.duration_minutes ?? 0) + minutes);
  const grown = await supabase.from("plan_items").update({ duration_minutes: length }).eq("id", slot.id).select("id").maybeSingle();
  if (grown.error || !grown.data) return fail(grown.error);
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({
      local_date: today,
      technique: "custom",
      segments: [{ kind: "focus", minutes }],
      subject_id: slot.subject_id,
      topic_id: slot.topic_id,
      plan_item_id: slot.id,
    })
    .select("id")
    .single();
  if (error || !data) {
    // Put the length back, so a slot never grows without the time to fill it.
    await supabase.from("plan_items").update({ duration_minutes: slot.duration_minutes }).eq("id", slot.id);
    if (error?.code === "23505") return { ok: false, error: "A session is already running. Finish it first." };
    return fail(error);
  }
  const session = await loadOpenSession(supabase);
  if (!session) return fail(null);
  await logActivity(supabase, {
    day: today,
    kind: "timer_extended",
    planItemId: slot.id,
    title: `${slot.title} made longer`,
    detail: `${lengthText(minutes)} more focus, now ${lengthText(length)} in all`,
  });
  refreshStudyScreens();
  return { ok: true, session, serverNow: Date.now() };
}

/** Break, resume, extend or restart: applied to the stored timer, so every device agrees on the clock. */
export async function changeSessionTimer(
  sessionId: string,
  change: TimerChange,
): Promise<SessionResult<{ timer: TimerSession; serverNow: number }>> {
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("study_sessions")
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at, plan_item_id")
    .eq("id", sessionId)
    .is("ended_at", null)
    .maybeSingle();
  if (readError) return fail(readError);
  if (!row) return ALREADY_ENDED;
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
  if (!saved) return ALREADY_ENDED;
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
 * started from a plan slot marks that slot done, except one stopped within its first minute (a slip, not a study
 * slot) and a mandatory one that didn't get its full time: those stay planned, and `unfinished` is the slot's title.
 * `revisionId` is the revision to ask about, when it is still open.
 *
 * `ranOut` is the timer finishing by itself. A tab that missed a break or a restart made somewhere else would call it
 * too early, so then it only counts when the time is really up here.
 */
export async function finishSession(
  sessionId: string,
  ranOut = false,
): Promise<SessionResult<{ focusSeconds: number; revisionId: string | null; unfinished: string | null; slotDone: boolean }>> {
  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("study_sessions")
    .select("id, technique, segments, started_at, paused_ms, paused_at, ended_at, plan_item_id, revision_id")
    .eq("id", sessionId)
    .single();
  if (readError || !row) return fail(readError, "That session no longer exists. Refresh and try again.");
  if (row.ended_at) return ALREADY_ENDED;

  const now = Date.now();
  const timer = timerFromRow(row);
  const view = computeTimer(timer, now);
  if (ranOut && (timer.pausedAt != null || !computeTimer(timer, now + RAN_OUT_SLACK_MS).finished))
    return { ok: false, error: "The timer was changed somewhere else, so it goes on." };
  const pausedMs = timer.pausedAt != null ? timer.pausedMs + Math.max(0, now - timer.pausedAt) : timer.pausedMs;
  // A slot that ran its full time counts in full, even when the last second or two went missing between clocks.
  const full = ranFullTime(timer.segments, view.focusSeconds);
  const focusSeconds = Math.min(86_400, full ? Math.max(view.focusSeconds, plannedFocusSeconds(timer.segments)) : view.focusSeconds);

  const { data: closed, error } = await supabase
    .from("study_sessions")
    .update({
      ended_at: new Date(now).toISOString(),
      paused_at: null,
      paused_ms: pausedMs,
      focus_seconds: focusSeconds,
    })
    .eq("id", sessionId)
    .is("ended_at", null)
    .select("id")
    .maybeSingle();
  if (error) return fail(error);
  // Two tabs can run out in the same second. Only the first one logs it.
  if (!closed) return ALREADY_ENDED;

  // A break slot has no focus to go by, only how long the break was.
  const isBreak = isBreakSlot(timer);
  const restSeconds = Math.floor(elapsedMs(timer, now) / 1000);
  const slip = isBreak ? !computeTimer(timer, now + RAN_OUT_SLACK_MS).finished && restSeconds < 60 : !full && focusSeconds < 60;
  let slot: string | null = null;
  let unfinished: string | null = null;
  /** It was more time on a slot that was done already. */
  let extra = false;
  if (row.plan_item_id) {
    const { data: item } = await supabase
      .from("plan_items")
      .select("title, status, mandatory, duration_minutes")
      .eq("id", row.plan_item_id)
      .maybeSingle();
    if (item?.status === "planned") {
      if (slip || (item.mandatory && !full)) unfinished = item.title;
      else {
        const done = await supabase
          .from("plan_items")
          .update({ status: "done", completed_at: new Date(now).toISOString() })
          .eq("id", row.plan_item_id)
          .eq("status", "planned")
          .select("title");
        slot = done.data?.[0]?.title ?? null;
      }
    } else if (item?.status === "done") {
      extra = true;
      // The slot grew by the whole extra time when it started. What wasn't used comes off again.
      const unused = full ? 0 : Math.round(plannedFocusSeconds(timer.segments) / 60) - Math.floor(focusSeconds / 60);
      if (unused > 0 && item.duration_minutes && item.duration_minutes < MAX_SLOT_MINUTES)
        await supabase
          .from("plan_items")
          .update({ duration_minutes: Math.max(1, item.duration_minutes - unused) })
          .eq("id", row.plan_item_id);
    }
  }
  // It may have been ticked on another screen while the timer ran. A slot that isn't done is asked about next time.
  let revisionId: string | null = null;
  if (row.revision_id && !unfinished) {
    const open = await supabase.from("revisions").select("id").eq("id", row.revision_id).is("completed_at", null).maybeSingle();
    revisionId = open.data?.id ?? null;
  }
  const viewer = await getViewer();
  const minutes = Math.floor(focusSeconds / 60);
  await logActivity(supabase, {
    day: localDate(new Date(now), viewer.timezone || "UTC"),
    kind: "timer_finished",
    planItemId: row.plan_item_id,
    title: slot ? `Finished ${slot}` : unfinished ? `Stopped ${unfinished} early` : "Session finished",
    detail: isBreak ? (slip ? "Under a minute, so it\u2019s still on the schedule" : `${lengthText(Math.max(1, Math.round(restSeconds / 60)))} of rest`) : `${minutes ? `${lengthText(minutes)} logged` : "Under a minute logged"}${slot ? ", slot marked done" : unfinished ? ", slot not done yet" : ""}`,
  });
  refreshStudyScreens();
  return { ok: true, focusSeconds, revisionId, unfinished, slotDone: slot !== null || (extra && !slip) };
}

/** Changes what the running session is about, without stopping the clock. */
export async function updateSessionFocus(
  sessionId: string,
  subjectId: string | null,
  topicId: string | null,
): Promise<SessionResult<object>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data: updated, error } = await supabase
    .from("study_sessions")
    .update({ subject_id: subjectId, topic_id: topicId, revision_id: await dueRevision(supabase, topicId, today) })
    .eq("id", sessionId)
    .is("ended_at", null)
    .select("plan_item_id");
  if (error) return fail(error);
  if (!updated.length) return ALREADY_ENDED;
  const [subject, topic] = await Promise.all([
    subjectId ? supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle() : null,
    topicId ? supabase.from("topics").select("name").eq("id", topicId).maybeSingle() : null,
  ]);
  const names = [subject?.data?.name, topic?.data?.name].filter(Boolean).join(" \u00b7 ");
  await logActivity(supabase, {
    day: today,
    kind: "timer_focus_changed",
    planItemId: updated[0].plan_item_id,
    title: names ? `Switched focus to ${names}` : "Cleared the subject",
  });
  refresh();
  return { ok: true };
}
