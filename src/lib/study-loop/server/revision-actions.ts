"use server";

import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";

/** Server Actions for the Revision table: tick or un-tick a spaced rep, and add a topic you've just learned. */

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

/** Add a sub-topic learned today: it joins the syllabus as done, and its revision rounds are planned. */
export async function addRevisionTopic(subjectId: string, rawName: string, rawNote: string): Promise<ActionResult<{ topicId: string }>> {
  const name = rawName.trim();
  const note = rawNote.trim();
  if (!name) return { ok: false, error: "Give the sub-topic a name." };
  if (name.length > 160) return { ok: false, error: "Keep the name under 160 characters." };
  if (note.length > 140) return { ok: false, error: "Keep the note under 140 characters." };

  const supabase = await createClient();
  const chapterId = await chapterFor(supabase, subjectId);
  if (!chapterId) return { ok: false, error: TRY_AGAIN };

  const topic = await supabase
    .from("topics")
    .insert({ chapter_id: chapterId, name, note: note || null })
    .select("id")
    .single();
  if (topic.error || !topic.data) return fail(topic.error);

  const { error } = await supabase.rpc("complete_topic", { p_topic_id: topic.data.id });
  if (error) return fail(error);
  refreshStudy();
  return { ok: true, topicId: topic.data.id };
}
