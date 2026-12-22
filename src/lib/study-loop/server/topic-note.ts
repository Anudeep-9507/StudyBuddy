import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { TopicNote } from "../topic-note";
import { must } from "./read";

type Embedded<T> = T | T[] | null | undefined;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface TopicNoteData {
  topicId: string;
  topic: string;
  /** "Chemistry · Ch 2 · Stereochemistry": where the topic sits in the syllabus. */
  place: string;
  note: TopicNote;
}

/** One topic with its note, or null when the student has no such topic. */
export async function loadTopicNote(topicId: string): Promise<TopicNoteData | null> {
  if (!UUID.test(topicId)) return null;
  const [, supabase] = await Promise.all([getViewer(), createClient()]);
  const row = must(
    await supabase.from("topics").select("id, name, note, note_body, chapters(name, subjects(name))").eq("id", topicId).maybeSingle(),
  );
  if (!row) return null;
  const chapter = one(row.chapters);
  const subject = one(chapter?.subjects);
  return {
    topicId: row.id,
    topic: row.name,
    place: [subject?.name, chapter?.name].filter(Boolean).join(" \u00b7 "),
    note: { title: row.note ?? "", body: row.note_body ?? "" },
  };
}
