"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_LADDER } from "../ladder";
import type { ActionResult } from "./actions";
import { chapterFor } from "./chapters";

const TRY_AGAIN = "That didn\u2019t save. Check your connection and try again.";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function refreshStudy() {
  revalidatePath("/calendar");
  revalidatePath("/revision");
  revalidatePath("/syllabus");
  revalidatePath("/today");
  refresh();
}

export interface ScheduleRevisionsInput {
  subjectId: string | null;
  topicIds: string[];
  /** A topic that isn't in the syllabus yet: it joins the subject's first chapter. */
  newTopic?: string;
  round: number;
  date: string;
}

/**
 * Calendar's "Schedule prompt for this date": puts round `round` of each topic on `date`. An open round moves to
 * that date; a missing round is added (sized to the student's ladder); a round already revised is left alone.
 * As on the Revision page, a topic that wasn't studied yet counts as studied from now on.
 */
export async function scheduleRevisions(input: ScheduleRevisionsInput): Promise<ActionResult<{ scheduled: number; moved: number }>> {
  const { subjectId, round, date } = input;
  const newTopic = input.newTopic?.trim() ?? "";
  const topicIds = [...new Set(input.topicIds)];
  if (!topicIds.length && !newTopic) return { ok: false, error: "Pick at least one topic." };
  if (newTopic.length > 160) return { ok: false, error: "Keep the topic name under 160 characters." };
  if (!Number.isInteger(round) || round < 1 || round > 10) return { ok: false, error: "Pick a repetition stage." };
  if (!ISO_DATE.test(date)) return { ok: false, error: "Pick a day on the calendar first." };

  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const [existing, profile] = await Promise.all([
    topicIds.length
      ? supabase.from("revisions").select("id, topic_id, round, total_rounds, completed_at").in("topic_id", topicIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("profiles").select("revision_ladder").eq("id", viewer.id).maybeSingle(),
  ]);
  if (existing.error || profile.error) return { ok: false, error: TRY_AGAIN };

  const rows = existing.data ?? [];
  const atRound = new Map(rows.filter((r) => r.round === round).map((r) => [r.topic_id, r]));
  const open = [...atRound.values()].filter((r) => !r.completed_at);
  const missing = topicIds.filter((id) => !atRound.has(id));
  if (!open.length && !missing.length && !newTopic) return { ok: false, error: "That repetition is already revised. Pick a later one." };

  if (newTopic) {
    const chapterId = subjectId ? await chapterFor(supabase, subjectId) : null;
    if (!chapterId) return { ok: false, error: TRY_AGAIN };
    const topic = await supabase.from("topics").insert({ chapter_id: chapterId, name: newTopic }).select("id").single();
    if (topic.error) return { ok: false, error: TRY_AGAIN };
    missing.push(topic.data.id);
  }

  if (open.length) {
    const { error } = await supabase.from("revisions").update({ due_on: date }).in("id", open.map((r) => r.id));
    if (error) return { ok: false, error: TRY_AGAIN };
  }
  if (missing.length) {
    const ladderLength = profile.data?.revision_ladder?.length || DEFAULT_LADDER.length;
    const { error } = await supabase.from("revisions").insert(
      missing.map((id) => ({
        topic_id: id,
        round,
        total_rounds: Math.max(round, ladderLength, ...rows.filter((r) => r.topic_id === id).map((r) => r.total_rounds)),
        due_on: date,
      })),
    );
    if (error) return { ok: false, error: TRY_AGAIN };
    const studied = await supabase
      .from("topics")
      .update({ status: "studied", studied_at: new Date().toISOString() })
      .in("id", missing)
      .in("status", ["not_started", "in_progress"]);
    if (studied.error) console.warn("marking scheduled topics studied failed:", studied.error.message);
  }

  refreshStudy();
  return { ok: true, scheduled: open.length + missing.length, moved: open.length };
}

/** Takes one open revision off the calendar. The topic, its other rounds and anything already revised stay. */
export async function removeRevision(id: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("revisions").delete().eq("id", id).is("completed_at", null).select("id");
  if (error) return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  refreshStudy();
  return data.length ? { ok: true } : { ok: false, error: "That revision is already done or gone." };
}
