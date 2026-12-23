"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import type { ActionResult } from "./actions";
import { renameSlots } from "./daily-slot";
import { placeSubject } from "./subjects";

/** Adds to, renames and deletes from the syllabus tree. Names are trimmed; the database also checks length. */
export type AddKind = "subject" | "chapter" | "topic" | "subtopic";
export type ItemKind = "subject" | "chapter" | "topic";

const LIMITS: Record<AddKind, number> = { subject: 80, chapter: 120, topic: 160, subtopic: 160 };
const TABLE = { subject: "subjects", chapter: "chapters", topic: "topics" } as const;
const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

function cleanName(kind: AddKind, raw: string): { name: string } | { error: string } {
  const name = raw.trim();
  if (!name) return { error: `Give the ${kind} a name.` };
  if (name.length > LIMITS[kind]) return { error: `Keep the name under ${LIMITS[kind]} characters.` };
  return { name };
}

function refreshStudy() {
  revalidatePath("/today");
  revalidatePath("/revision");
  revalidatePath("/calendar");
  refresh();
}

export async function addSyllabusItem(kind: AddKind, rawName: string, parentId?: string): Promise<ActionResult<{ id: string }>> {
  const clean = cleanName(kind, rawName);
  if ("error" in clean) return { ok: false, error: clean.error };
  const { name } = clean;
  const supabase = await createClient();
  if (kind === "subject") return addSubject(name, "");
  let res;
  if (kind === "chapter") {
    res = await supabase.from("chapters").insert({ name, subject_id: parentId as string }).select("id").single();
  } else if (kind === "topic") {
    res = await supabase.from("topics").insert({ name, chapter_id: parentId as string }).select("id").single();
  } else {
    const parent = await supabase.from("topics").select("chapter_id").eq("id", parentId as string).single();
    if (parent.error || !parent.data) return { ok: false, error: "That topic no longer exists. Refresh and try again." };
    res = await supabase
      .from("topics")
      .insert({ name, chapter_id: parent.data.chapter_id, parent_topic_id: parentId as string })
      .select("id")
      .single();
  }
  if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
  refreshStudy();
  return { ok: true, id: res.data.id };
}

/** Adds a subject with an optional exam or target line ("MCAT · May 18"). */
export async function addSubject(rawName: string, rawExam: string): Promise<ActionResult<{ id: string }>> {
  const clean = cleanName("subject", rawName);
  if ("error" in clean) return { ok: false, error: clean.error };
  const exam = rawExam.trim();
  if (exam.length > 60) return { ok: false, error: "Keep the exam line under 60 characters." };
  const supabase = await createClient();
  const place = await placeSubject(supabase, clean.name);
  if (!place) return { ok: false, error: SAVE_FAILED };
  if (place.taken) return { ok: false, error: `You already have ${place.taken.name}.` };
  const res = await supabase
    .from("subjects")
    .insert({ name: clean.name, exam_label: exam || null, position: place.position })
    .select("id")
    .single();
  if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
  refreshStudy();
  return { ok: true, id: res.data.id };
}

export async function renameSyllabusItem(kind: ItemKind, id: string, rawName: string): Promise<ActionResult<object>> {
  const clean = cleanName(kind, rawName);
  if ("error" in clean) return { ok: false, error: clean.error };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  if (kind === "subject") {
    const place = await placeSubject(supabase, clean.name, id);
    if (!place) return { ok: false, error: SAVE_FAILED };
    if (place.taken) return { ok: false, error: `You already have ${place.taken.name}.` };
  }
  const old = await supabase.from(TABLE[kind]).select("name").eq("id", id).maybeSingle();
  if (old.error) return { ok: false, error: SAVE_FAILED };
  if (!old.data) return { ok: false, error: `That ${kind} no longer exists. Refresh and try again.` };
  const { error } = await supabase.from(TABLE[kind]).update({ name: clean.name }).eq("id", id);
  if (error) return { ok: false, error: SAVE_FAILED };
  if (kind !== "chapter") {
    try {
      await renameSlots(supabase, `${kind}_id`, id, old.data.name, clean.name, localDate(new Date(), viewer.timezone || "UTC"));
    } catch (err) {
      console.warn("renaming its slots failed:", err);
    }
  }
  refreshStudy();
  return { ok: true };
}

/** Deletes the item and everything under it, revisions included. The UI confirms first. */
export async function deleteSyllabusItem(kind: ItemKind, id: string): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { error } = await supabase.from(TABLE[kind]).delete().eq("id", id);
  if (error) return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  refreshStudy();
  return { ok: true };
}
