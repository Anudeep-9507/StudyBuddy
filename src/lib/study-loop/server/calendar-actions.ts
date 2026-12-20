"use server";

import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_LADDER } from "../ladder";
import type { ActionResult } from "./actions";

const TRY_AGAIN = "That didn\u2019t save. Check your connection and try again.";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Calendar's "Schedule prompt for this date": puts round `round` of a topic on `date`. An open round moves to
 * that date; a missing round is added (sized to the student's ladder); a round already revised is left alone.
 */
export async function scheduleRevision(input: {
  topicId: string;
  round: number;
  date: string;
}): Promise<ActionResult<{ moved: boolean }>> {
  const { topicId, round, date } = input;
  if (!topicId) return { ok: false, error: "Pick a topic from your syllabus." };
  if (!Number.isInteger(round) || round < 1 || round > 10) return { ok: false, error: "Pick a repetition stage." };
  if (!ISO_DATE.test(date)) return { ok: false, error: "Pick a day on the calendar first." };

  const supabase = await createClient();
  const [{ data: rows, error: readError }, { data: claims }] = await Promise.all([
    supabase.from("revisions").select("id, round, total_rounds, completed_at").eq("topic_id", topicId),
    supabase.auth.getClaims(),
  ]);
  if (readError) return { ok: false, error: TRY_AGAIN };

  const existing = (rows ?? []).find((r) => r.round === round);
  if (existing?.completed_at) return { ok: false, error: `Rep ${round} of this topic is already revised.` };

  if (existing) {
    const { error } = await supabase.from("revisions").update({ due_on: date }).eq("id", existing.id);
    if (error) return { ok: false, error: TRY_AGAIN };
  } else {
    const { data: profile } = await supabase
      .from("profiles")
      .select("revision_ladder")
      .eq("id", claims?.claims?.sub ?? "")
      .maybeSingle();
    const ladderLength = (profile?.revision_ladder as number[] | null | undefined)?.length ?? DEFAULT_LADDER.length;
    const totalRounds = Math.max(round, ladderLength, ...(rows ?? []).map((r) => r.total_rounds as number));
    const { error } = await supabase
      .from("revisions")
      .insert({ topic_id: topicId, round, total_rounds: totalRounds, due_on: date });
    if (error) return { ok: false, error: TRY_AGAIN };
  }

  revalidatePath("/planner");
  revalidatePath("/revision");
  revalidatePath("/syllabus");
  revalidatePath("/today");
  refresh();
  return { ok: true, moved: Boolean(existing) };
}
