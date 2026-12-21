import "server-only";

import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import { suggestExam, type ExamPlan } from "../exam";

export interface ExamData {
  today: ISODate;
  /** Null when it couldn't be read: the screens then show nothing about exams, rather than asking again. */
  plan: ExamPlan | null;
}

/** The exam the student is preparing for, or whether to ask. Best effort: the screen around it still loads. */
export async function loadExam(): Promise<ExamData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data, error } = await supabase.from("exam_plans").select("name, exam_date, starts_on").maybeSingle();
  if (error) {
    console.warn("exam_plans read failed:", error.message);
    return { today, plan: null };
  }
  if (data?.name && data.exam_date && data.starts_on)
    return { today, plan: { status: "set", exam: { name: data.name, date: data.exam_date, startsOn: data.starts_on } } };
  const subjects = await supabase.from("subjects").select("exam_label, exam_date").is("archived_at", null).order("position");
  return {
    today,
    plan: {
      status: data ? "none" : "unasked",
      suggestion: suggestExam((subjects.data ?? []).map((s) => ({ label: s.exam_label, date: s.exam_date })), today),
    },
  };
}
