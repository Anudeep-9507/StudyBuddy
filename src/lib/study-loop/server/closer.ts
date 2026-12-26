import "server-only";
import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { AimProgress } from "../closer";
import { localDate } from "../dates";
import { loadExam } from "./exam";

/** What the student works towards and the study in it so far, for Buddy's day gained. Null when it can't be read. */
export const loadAimProgress = cache(async (): Promise<AimProgress | null> => {
  const [viewer, supabase, { plan }] = await Promise.all([getViewer(), createClient(), loadExam()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const exam = plan?.status === "set" && !(plan.exam.date && plan.exam.date < today) ? plan.exam : null;
  let days = supabase.from("study_days").select("study_seconds, status").lt("day", today);
  if (exam) days = days.gte("day", exam.startsOn);
  const { data, error } = await days;
  if (error) {
    console.warn("loading the study days failed:", error.message);
    return null;
  }
  return { exam, today, before: { days: data.filter((d) => d.status === "completed").length, seconds: data.reduce((n, d) => n + d.study_seconds, 0) } };
});
