import "server-only";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import { subjectTone, type RevisionSubject } from "../revision-table";
import { sortTests, type TestRow } from "../test-tracker";
import { alongside, must, selectAll } from "./read";

/** Whether the student takes tests, for Settings. Null when it couldn't be read. */
export type TestAnswer = "unasked" | "yes" | "no" | null;

/** Best effort: Settings still loads without it. */
export async function loadTestAnswer(): Promise<TestAnswer> {
  const [, supabase] = await Promise.all([getViewer(), createClient()]);
  const { data, error } = await supabase.from("test_settings").select("takes_tests").maybeSingle();
  if (error) {
    console.warn("test_settings read failed:", error.message);
    return null;
  }
  return data ? (data.takes_tests ? "yes" : "no") : "unasked";
}

export interface TestTrackerData {
  today: ISODate;
  subjects: RevisionSubject[];
  rows: TestRow[];
}

/** The student's tests, for the test tracker page. Someone who hasn't said they take tests goes back to Syllabus, which asks. */
export async function loadTestTracker(): Promise<TestTrackerData> {
  const tests = await loadTests();
  return tests && tests !== "unasked" ? tests : redirect("/syllabus");
}

/** The student's tests, for the card on Syllabus; "unasked" to ask whether they take any, null to show nothing. Best effort: Syllabus still loads. */
export async function loadTestCard(): Promise<TestTrackerData | "unasked" | null> {
  try {
    return await loadTests();
  } catch (e) {
    // Signing in again is a redirect, which must get through: this throws it again.
    await getViewer();
    console.warn("test card read failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Null when the student said they take none. */
async function loadTests(): Promise<TestTrackerData | "unasked" | null> {
  const supabase = await createClient();
  const reads = Promise.all([
    supabase.from("test_settings").select("takes_tests").maybeSingle(),
    supabase.from("subjects").select("id, name, archived_at").order("position").order("created_at"),
    selectAll((from, to) =>
      supabase
        .from("tests")
        .select("id, name, subject_id, test_date, taken, score, max_score")
        .order("test_date")
        .order("id")
        .range(from, to),
    ),
  ]);
  const [viewer, [answer, subjectRows, tests]] = await alongside(getViewer(), reads);
  const settings = must(answer);
  if (!settings) return "unasked";
  if (!settings.takes_tests) return null;
  // The same colours as Revision: by place among the live subjects.
  const all = must(subjectRows) ?? [];
  const subjects = all.filter((s) => !s.archived_at).map((s, i) => ({ id: s.id, name: s.name, tone: subjectTone(i) }));
  const toneOf = new Map(subjects.map((s) => [s.id, s.tone]));
  const nameOf = new Map(all.map((s) => [s.id, s.name]));

  const rows = tests.map((t): TestRow => ({
    id: t.id,
    name: t.name,
    subjectId: t.subject_id,
    subject: (t.subject_id && nameOf.get(t.subject_id)) || null,
    tone: (t.subject_id && toneOf.get(t.subject_id)) || "sky",
    date: t.test_date,
    taken: t.taken,
    result: t.score != null && t.max_score != null ? { score: Number(t.score), max: Number(t.max_score) } : null,
  }));
  return { today: localDate(new Date(), viewer.timezone || "UTC"), subjects, rows: sortTests(rows) };
}
