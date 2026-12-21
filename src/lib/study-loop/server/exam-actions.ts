"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import { examProblem, type Exam } from "../exam";
import type { ActionResult } from "./actions";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

/** Saves the exam to count down to; null means "not preparing for one", which also stops Today asking. */
export async function saveExam(exam: Exam | null): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  if (exam) {
    const problem = examProblem(exam, localDate(new Date(), viewer.timezone || "UTC"));
    if (problem) return { ok: false, error: problem };
  }
  const { error } = await supabase.from("exam_plans").upsert(
    {
      user_id: viewer.id,
      name: exam?.name.trim() ?? null,
      exam_date: exam?.date ?? null,
      starts_on: exam?.startsOn ?? null,
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/today");
  revalidatePath("/settings");
  refresh();
  return { ok: true };
}
