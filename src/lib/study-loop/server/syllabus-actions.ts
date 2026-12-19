"use server";

import { refresh, revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";

/** Adds to the syllabus tree. Names are trimmed; the database checks their length. */
export type AddKind = "subject" | "chapter" | "topic";

const LIMITS: Record<AddKind, number> = { subject: 80, chapter: 120, topic: 160 };

export async function addSyllabusItem(
  kind: AddKind,
  rawName: string,
  parentId?: string,
): Promise<ActionResult<{ id: string }>> {
  const name = rawName.trim();
  if (!name) return { ok: false, error: `Give the ${kind} a name.` };
  if (name.length > LIMITS[kind]) return { ok: false, error: `Keep the name under ${LIMITS[kind]} characters.` };
  const supabase = await createClient();
  const res =
    kind === "subject"
      ? await supabase.from("subjects").insert({ name }).select("id").single()
      : kind === "chapter"
        ? await supabase.from("chapters").insert({ name, subject_id: parentId as string }).select("id").single()
        : await supabase.from("topics").insert({ name, chapter_id: parentId as string }).select("id").single();
  if (res.error || !res.data) return { ok: false, error: "That didn\u2019t save. Check your connection and try again." };
  revalidatePath("/today");
  refresh();
  return { ok: true, id: res.data.id };
}
