import "server-only";
import type { createClient } from "@/lib/supabase/server";

/** The chapter for a topic that isn't in the syllabus yet: the subject's first chapter, or a new "General" one. */
export async function chapterFor(supabase: Awaited<ReturnType<typeof createClient>>, subjectId: string): Promise<string | null> {
  const first = await supabase
    .from("chapters")
    .select("id")
    .eq("subject_id", subjectId)
    .order("position")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (first.data) return first.data.id;
  if (first.error) return null;
  const made = await supabase.from("chapters").insert({ subject_id: subjectId, name: "General" }).select("id").single();
  return made.data?.id ?? null;
}
