"use server";

import type { ActionResult } from "@/lib/study-loop/server/actions";
import { createClient } from "@/lib/supabase/server";
import { isFeedback, type Feedback } from "./feedback";

/** Sends feedback. Who it is from is stored only when they ticked "Share my profile" (migration feedback_sharing). */
export async function sendFeedback(feedback: Feedback): Promise<ActionResult<object>> {
  const failed = { ok: false as const, error: "That didn\u2019t send. Your words are still here, so try again in a moment." };
  if (!isFeedback(feedback)) return failed;
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_feedback", {
    p_kind: feedback.kind,
    p_place: feedback.place,
    p_comment: feedback.comment.trim() || null,
    ...(feedback.share && { p_share: true }),
  });
  return error ? failed : { ok: true };
}
