"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import { AIM_KINDS, examProblem, type AimKind, type Exam } from "../exam";
import type { ActionResult } from "./actions";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

/**
 * Saves the exam or goal Today shows. null means "nothing to count down to", which also stops Today asking; `kind`
 * then keeps what they are working towards (default: an exam, as "Not now" on Today's exam question means).
 */
export async function saveExam(exam: Exam | null, kind: AimKind = "exam"): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  if (exam) {
    const problem = examProblem(exam, localDate(new Date(), viewer.timezone || "UTC"));
    if (problem) return { ok: false, error: problem };
  } else if (!AIM_KINDS.includes(kind)) return { ok: false, error: SAVE_FAILED };
  const { error } = await supabase.from("exam_plans").upsert(
    {
      user_id: viewer.id,
      kind: exam?.kind ?? kind,
      name: exam?.name.trim() ?? null,
      exam_date: exam?.date || null,
      starts_on: exam?.startsOn ?? null,
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, error: SAVE_FAILED };
  // The kind sets the words on every screen (lib/aim-words.ts), so the whole app redraws.
  revalidatePath("/", "layout");
  refresh();
  return { ok: true };
}
