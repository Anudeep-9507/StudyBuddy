"use server";

import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { scheduleError } from "../revision-schedule";
import type { ActionResult } from "./actions";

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
  revalidatePath("/planner");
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

/** The chapter a topic added from Revision goes in: the subject's first chapter, or a new "General" one. */
async function chapterFor(supabase: Awaited<ReturnType<typeof createClient>>, subjectId: string): Promise<string | null> {
  const first = await supabase
    .from("chapters")
    .select("id")
    .eq("subject_id", subjectId)
    .order("position")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (first.data) return first.data.id;
  const made = await supabase.from("chapters").insert({ subject_id: subjectId, name: "General" }).select("id").single();
  return made.data?.id ?? null;
}

export interface AddToRevisionInput {
  subjectId: string;
  /** Syllabus topics to add. */
  topicIds: string[];
  /** A topic that isn't in the syllabus yet: it joins the subject's first chapter. */
  newTopic?: string;
  /** The revision schedule for these topics; it also becomes the subject's default. */
  schedule?: number[];
}

/**
 * Adds topics to revision. Their rounds follow the chosen schedule, saved first as the subject's default, and start
 * today. Topics already in revision are left as they are.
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
  if (!topicIds.length && !newTopic) return { ok: false, error: "Pick at least one topic to revise." };

  const supabase = await createClient();
  if (schedule) {
    const { error } = await supabase.rpc("set_revision_schedule", { p_subject_id: subjectId, p_ladder: schedule });
    if (error) return fail(error);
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
  return { ok: true, added: r.added, firstDueOn: r.first_due_on };
}
