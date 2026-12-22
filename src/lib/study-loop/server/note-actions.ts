"use server";

import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { cleanNote, noteProblem, type TopicNote } from "../topic-note";
import type { ActionResult } from "./actions";

/** Writes a topic's note, or clears it with null. */
async function writeNote(topicId: string, note: TopicNote | null, failed: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .update({ note: note?.title ?? null, note_body: note?.body || null })
    .eq("id", topicId)
    .select("id");
  if (error) return { ok: false, error: failed };
  if (!data.length) return { ok: false, error: "That topic no longer exists. Refresh and try again." };
  revalidatePath("/revision");
  refresh();
  return { ok: true };
}

export async function saveTopicNote(topicId: string, input: TopicNote): Promise<ActionResult<object>> {
  const problem = noteProblem(input);
  if (problem) return { ok: false, error: problem };
  return writeNote(topicId, cleanNote(input), "That didn\u2019t save. Check your connection and try again.");
}

/** Clears the note. The topic and its revisions stay. The UI confirms first. */
export async function deleteTopicNote(topicId: string): Promise<ActionResult<object>> {
  return writeNote(topicId, null, "That didn\u2019t delete. Check your connection and try again.");
}
