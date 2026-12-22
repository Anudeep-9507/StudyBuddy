"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import type { ActionResult } from "@/lib/study-loop/server/actions";
import { createClient } from "@/lib/supabase/server";
import { answersProblem, cleanSubjects, type OnboardingAnswers } from "../plan";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

/**
 * Turns the welcome answers into a ready account: the exam Today counts down to, the first subjects, the name and the
 * usual daily goal. Today's own goal stays open, because it locks for the day once set. The account is marked as
 * welcomed last, so a failure part-way can simply be retried.
 */
export async function finishOnboarding(answers: OnboardingAnswers): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  if (!viewer.needsOnboarding) return { ok: true };
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const problem = answersProblem(answers, today);
  if (problem) return { ok: false, error: problem };
  const target = answers.target.trim();
  const isExam = answers.aim === "exam";

  // An exam with a date starts the countdown. Someone here for anything else isn't asked about exams on Today; an exam
  // still missing its name or date is, so nothing is written for it.
  if (!isExam || (target && answers.by)) {
    const { error } = await supabase.from("exam_plans").upsert(
      {
        user_id: viewer.id,
        name: isExam ? target : null,
        exam_date: isExam ? answers.by : null,
        starts_on: isExam ? today : null,
      },
      { onConflict: "user_id" },
    );
    if (error) return { ok: false, error: SAVE_FAILED };
  }

  const wanted = cleanSubjects(answers.subjects);
  if (wanted.length) {
    const have = await supabase.from("subjects").select("name");
    if (have.error) return { ok: false, error: SAVE_FAILED };
    const names = new Set(have.data.map((s) => s.name.toLowerCase()));
    const rows = wanted
      .map((name, position) => ({ name, position, exam_label: isExam && target ? target : null }))
      .filter((s) => !names.has(s.name.toLowerCase()));
    if (rows.length) {
      const { error } = await supabase.from("subjects").insert(rows);
      if (error) return { ok: false, error: SAVE_FAILED };
    }
  }

  // What they are working towards has no table of its own yet, so it is kept with the account. Not worth failing over.
  const kept = await supabase.auth.updateUser({ data: { aim: { kind: answers.aim, target, by: answers.by } } });
  if (kept.error) console.warn("Saving the aim failed:", kept.error.message);

  const profile = await supabase
    .from("profiles")
    .update({
      display_name: answers.name.trim(),
      daily_goal_minutes: answers.goalMinutes,
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", viewer.id)
    .select("id")
    .single();
  if (profile.error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** "Skip for now": straight to the app with the defaults, and never asked again. */
export async function skipOnboarding(): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  if (!viewer.needsOnboarding) return { ok: true };
  const { error } = await supabase
    .from("profiles")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", viewer.id)
    .select("id")
    .single();
  if (error) return { ok: false, error: SAVE_FAILED };
  revalidatePath("/", "layout");
  return { ok: true };
}
