"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { resultProblem, testProblem, type TestDraft, type TestResult } from "../test-tracker";
import type { ActionResult } from "./actions";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";
const GONE = "That test is gone. Reload the page.";

function refreshTests() {
  revalidatePath("/tests");
  revalidatePath("/settings");
  revalidatePath("/syllabus");
  refresh();
}

/** The subject with this name, added to the syllabus when there isn't one yet; null when that failed. */
async function subjectNamed(supabase: Awaited<ReturnType<typeof createClient>>, name: string): Promise<string | null> {
  const { data, error } = await supabase.from("subjects").select("id, name").is("archived_at", null);
  if (error) return null;
  const same = data.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return same.id;
  const added = await supabase.from("subjects").insert({ name }).select("id").single();
  if (added.error) return null;
  revalidatePath("/revision");
  revalidatePath("/calendar");
  return added.data.id;
}

/** Saves the answer to "Do you take any tests?". A no hides the test tracker and keeps its tests. */
export async function saveTakesTests(takesTests: boolean): Promise<ActionResult<object>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const { error } = await supabase
    .from("test_settings")
    .upsert({ user_id: viewer.id, takes_tests: takesTests === true }, { onConflict: "user_id" });
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshTests();
  return { ok: true };
}

/** Adds a test, or changes the one with `id`. */
export async function saveTest(id: string | null, test: TestDraft): Promise<ActionResult<object>> {
  const problem = testProblem(test);
  if (problem) return { ok: false, error: problem };
  const supabase = await createClient();
  const newSubject = test.newSubject?.trim();
  const subjectId = newSubject ? await subjectNamed(supabase, newSubject) : test.subjectId;
  if (newSubject && !subjectId) return { ok: false, error: SAVE_FAILED };
  const values = { name: test.name.trim(), subject_id: subjectId, test_date: test.date };
  const { data, error } = await (id
    ? supabase.from("tests").update(values).eq("id", id).select("id")
    : supabase.from("tests").insert(values).select("id"));
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshTests();
  return data.length ? { ok: true } : { ok: false, error: GONE };
}

/** Marks a test as taken, with its result when it is out, or as not taken, which drops the result. */
export async function markTest(id: string, taken: boolean, result: TestResult | null): Promise<ActionResult<object>> {
  const kept = taken ? result : null;
  const problem = kept && resultProblem(kept);
  if (problem) return { ok: false, error: problem };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tests")
    .update({ taken, score: kept?.score ?? null, max_score: kept?.max ?? null })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: SAVE_FAILED };
  refreshTests();
  return data.length ? { ok: true } : { ok: false, error: GONE };
}

export async function deleteTest(id: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase.from("tests").delete().eq("id", id);
  if (error) return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  refreshTests();
  return { ok: true };
}
