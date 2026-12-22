"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { scheduleError } from "../revision-schedule";
import type { ActionResult } from "./actions";
import { chapterFor } from "./chapters";

/** Server Actions for the Revision table: tick or un-tick a spaced rep, and add topics to revision. */

const TRY_AGAIN = "That didn\u2019t save. Check your connection and try again.";
const OURS = ["P0002", "23514", "22023", "42501"];

function fail(error: { message?: string; code?: string } | null): { ok: false; error: string } {
  return { ok: false, error: error?.code && OURS.includes(error.code) && error.message ? error.message : TRY_AGAIN };
}

function refreshStudy() {
  revalidatePath("/today");
  revalidatePath("/syllabus");
  revalidatePath("/revision");
  revalidatePath("/calendar");
  refresh();
}

/** Tick (complete as "Got it") or un-tick a rep. The database keeps reps in order. */
export async function setRepDone(revisionId: string, done: boolean): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = done
    ? await supabase.rpc("complete_revision", { p_revision_id: revisionId, p_outcome: "got_it" })
    : await supabase.rpc("uncomplete_revision", { p_revision_id: revisionId });
  if (error) return fail(error);
  refreshStudy();
  return { ok: true };
}

export interface AddToRevisionInput {
  subjectId: string;
  /** Syllabus topics to add. */
  topicIds: string[];
  /** A topic already in revision to revise again: its open rounds make way for the schedule, from today. */
  againTopicId?: string;
  /** A topic that isn't in the syllabus yet: it joins the subject's first chapter. */
  newTopic?: string;
  /** The revision schedule for these topics; it also becomes the subject's default. */
  schedule?: number[];
}

/**
 * Adds topics to revision. Their rounds follow the chosen schedule, saved first as the subject's default, and start
 * today. Topics already in revision are left as they are, except `againTopicId`.
 */
export async function addToRevision(input: AddToRevisionInput): Promise<ActionResult<{ added: number; firstDueOn: string | null }>> {
  const { subjectId, schedule } = input;
  const newTopic = input.newTopic?.trim() ?? "";
  if (newTopic.length > 160) return { ok: false, error: "Keep the topic name under 160 characters." };
  if (schedule) {
    const problem = scheduleError(schedule);
    if (problem) return { ok: false, error: problem };
  }
  const topicIds = [...new Set(input.topicIds)];
  if (!topicIds.length && !newTopic && !input.againTopicId) return { ok: false, error: "Pick at least one topic to revise." };

  const supabase = await createClient();
  if (schedule) {
    const { error } = await supabase.rpc("set_revision_schedule", { p_subject_id: subjectId, p_ladder: schedule });
    if (error) return fail(error);
  }

  let again: string | null = null;
  if (input.againTopicId) {
    if (!schedule) return { ok: false, error: "Choose a revision schedule first." };
    const res = await reviseAgain(supabase, input.againTopicId, schedule);
    if (!res.ok) return res;
    again = res.firstDueOn;
    if (!topicIds.length && !newTopic) {
      refreshStudy();
      return { ok: true, added: 1, firstDueOn: again };
    }
  }

  if (newTopic) {
    const chapterId = await chapterFor(supabase, subjectId);
    if (!chapterId) return { ok: false, error: TRY_AGAIN };
    const topic = await supabase.from("topics").insert({ chapter_id: chapterId, name: newTopic }).select("id").single();
    if (topic.error || !topic.data) return fail(topic.error);
    topicIds.push(topic.data.id);
  }

  const { data, error } = await supabase.rpc("add_to_revision", { p_topic_ids: topicIds });
  if (error || !data) return fail(error);
  const r = data as { added: number; first_due_on: string | null };
  refreshStudy();
  return { ok: true, added: r.added + (again ? 1 : 0), firstDueOn: r.first_due_on ?? again };
}

/**
 * Starts a topic's schedule again from today. Revisions already done stay, and the new rounds number on from them.
 * New rounds are written before leftover ones go, so a failure half-way never leaves the topic without revisions.
 */
async function reviseAgain(
  supabase: Awaited<ReturnType<typeof createClient>>,
  topicId: string,
  schedule: number[],
): Promise<ActionResult<{ firstDueOn: string }>> {
  const viewer = await getViewer();
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const done = await supabase
    .from("revisions")
    .select("round")
    .eq("topic_id", topicId)
    .not("completed_at", "is", null)
    .order("round", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (done.error) return fail(done.error);
  const before = done.data?.round ?? 0;
  const total = before + schedule.length;
  const added = await supabase.from("revisions").upsert(
    schedule.map((day, i) => ({ topic_id: topicId, round: before + i + 1, total_rounds: total, due_on: addDays(today, day) })),
    { onConflict: "topic_id,round" },
  );
  if (added.error) return fail(added.error);
  const [leftover, finished] = await Promise.all([
    supabase.from("revisions").delete().eq("topic_id", topicId).is("completed_at", null).gt("round", total),
    supabase.from("revisions").update({ total_rounds: total }).eq("topic_id", topicId).lte("round", before),
  ]);
  if (leftover.error || finished.error) return fail(leftover.error ?? finished.error);
  return { ok: true, firstDueOn: addDays(today, schedule[0]) };
}
