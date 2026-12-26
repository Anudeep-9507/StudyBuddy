"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import type { ActionResult } from "@/lib/study-loop/server/actions";
import { createClient } from "@/lib/supabase/server";
import { answersProblem, cleanSubjects, type OnboardingAnswers } from "../plan";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

/**
 * Turns the welcome answers into a ready account: what Today counts down to (an exam, or a goal of another kind), the
 * first subjects, the name and the daily goal. Each answer is kept in one place only, where the app reads it: the aim
 * in exam_plans, subjects in subjects, the streak goal in streak_goals, the rest on the profile. The account is marked as welcomed last, so a failure
 * part-way can simply be retried.
 */
export async function finishOnboarding(answers: OnboardingAnswers): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  if (!viewer.needsOnboarding) return { ok: true };
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const problem = answersProblem(answers, today);
  if (problem) return { ok: false, error: problem };
  const target = answers.target.trim();
  const isExam = answers.aim === "exam";

  // An exam with a date starts the countdown; any other goal shows on Today once it has a name, with or without a
  // date. Someone here for anything but an exam isn't asked about exams on Today. An exam still missing its name or
  // date is, so nothing is written for it.
  if (!isExam || (target && answers.by)) {
    const named = !!target;
    const { error } = await supabase.from("exam_plans").upsert(
      {
        user_id: viewer.id,
        kind: answers.aim,
        name: named ? target : null,
        exam_date: named ? answers.by : null,
        starts_on: named ? today : null,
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

  // Not worth holding anyone up for: without a goal, Buddy asks again in the app.
  const goal = await supabase.rpc("set_streak_goal", { p_days: answers.streakGoal });
  if (goal.error) console.warn("set_streak_goal failed:", goal.error.message);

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
