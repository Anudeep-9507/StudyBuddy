import "server-only";

import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import { AIM_KINDS, suggestExam, type AimKind, type ExamPlan } from "../exam";

export interface ExamData {
  today: ISODate;
  /** Null when it couldn't be read: the screens then show nothing about exams, rather than asking again. */
  plan: ExamPlan | null;
}

/** What the student is working towards, or whether to ask. Best effort: the screen around it still loads. Read once a request. */
export const loadExam = cache(async (): Promise<ExamData> => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const { data, error } = await supabase.from("exam_plans").select("kind, name, exam_date, starts_on").maybeSingle();
  if (error) {
    console.warn("exam_plans read failed:", error.message);
    return { today, plan: null };
  }
  const kind = data && (AIM_KINDS as readonly string[]).includes(data.kind) ? (data.kind as AimKind) : null;
  if (kind && data?.name && data.starts_on && (data.exam_date || kind !== "exam"))
    return { today, plan: { status: "set", exam: { kind, name: data.name, date: data.exam_date, startsOn: data.starts_on } } };
  const subjects = await supabase.from("subjects").select("exam_label, exam_date").is("archived_at", null).order("position");
  return {
    today,
    plan: {
      status: data ? "none" : "unasked",
      kind,
      suggestion: suggestExam((subjects.data ?? []).map((s) => ({ label: s.exam_label, date: s.exam_date })), today),
    },
  };
});
