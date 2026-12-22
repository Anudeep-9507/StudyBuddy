import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import { must, selectAll } from "./read";
import { nextRep, sortRows, subjectTone, type RevisionRow, type RevisionSubject } from "../revision-table";

type Embedded<T> = T | T[] | null | undefined;
const many = <T,>(x: Embedded<T>): T[] => (Array.isArray(x) ? x : x ? [x] : []);

/** A topic you can pick when adding to revision. Subtopics sit under their topic. */
export interface PickableTopic {
  id: string;
  name: string;
  /** Already has revision rounds. */
  inRevision: boolean;
  subtopics: PickableTopic[];
}

export interface PickableChapter {
  id: string;
  subjectId: string;
  name: string;
  topics: PickableTopic[];
}

export interface RevisionTableData {
  today: ISODate;
  /** Each subject with its revision schedule (null until the student picks one). */
  subjects: (RevisionSubject & { ladder: number[] | null })[];
  /** The syllabus, for picking topics to add. */
  chapters: PickableChapter[];
  rows: RevisionRow[];
}

/** Every studied topic with its spaced reps, for the Revision table. */
export async function loadRevisionTable(): Promise<RevisionTableData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  const [subjectsRes, chaptersRes, topicsRes] = await Promise.all([
    supabase.from("subjects").select("id, name, revision_ladder").is("archived_at", null).order("position").order("created_at"),
    selectAll((from, to) =>
      supabase.from("chapters").select("id, subject_id, name").order("position").order("created_at").order("id").range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from("topics")
        .select("id, chapter_id, parent_topic_id, name, note, studied_at, created_at, revisions(id, round, due_on, completed_at, created_at)")
        .order("position")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);

  const subjects = (must(subjectsRes) ?? []).map((s, i) => ({
    id: s.id,
    name: s.name,
    tone: subjectTone(i),
    ladder: s.revision_ladder?.length ? s.revision_ladder : null,
  }));
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const subjectOfChapter = new Map(chaptersRes.map((c) => [c.id, c.subject_id]));

  // The pick list: chapters of live subjects, topics in syllabus order, subtopics under their topic.
  const chapters: PickableChapter[] = chaptersRes
    .filter((c) => byId.has(c.subject_id))
    .map((c) => ({ id: c.id, subjectId: c.subject_id, name: c.name, topics: [] }));
  const chapterById = new Map(chapters.map((c) => [c.id, c]));
  const pickable = new Map<string, PickableTopic>();
  for (const t of topicsRes) {
    pickable.set(t.id, { id: t.id, name: t.name, inRevision: many(t.revisions).length > 0, subtopics: [] });
  }
  for (const t of topicsRes) {
    const item = pickable.get(t.id) as PickableTopic;
    const parent = t.parent_topic_id ? pickable.get(t.parent_topic_id) : null;
    if (parent) parent.subtopics.push(item);
    else chapterById.get(t.chapter_id)?.topics.push(item);
  }

  const rows: RevisionRow[] = [];
  for (const t of topicsRes) {
    const subject = byId.get(subjectOfChapter.get(t.chapter_id) ?? "");
    const revs = many(t.revisions);
    if (!subject || !revs.length) continue;
    const reps = revs
      .map((r) => ({ id: r.id, round: r.round, dueOn: r.due_on, done: r.completed_at !== null }))
      .sort((a, b) => a.round - b.round);
    // Learned on the day it was studied; a topic un-marked in the syllabus keeps the day it joined revision.
    const added = revs.map((r) => r.created_at).sort()[0];
    rows.push({
      topicId: t.id,
      topic: t.name,
      subjectId: subject.id,
      subject: subject.name,
      tone: subject.tone,
      learnedOn: localDate(new Date(t.studied_at ?? added), viewer.timezone || "UTC"),
      note: t.note,
      reps,
      ...nextRep(reps, today),
    });
  }

  return { today, subjects, chapters, rows: sortRows(rows) };
}
