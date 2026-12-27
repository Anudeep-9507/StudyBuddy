import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, shortTime } from "../dates";
import { alongside, must, selectAll } from "./read";

/** A topic's place on the Syllabus screen: To Study, In progress, or Mastered (studied, revisions scheduled or done). */
export type TopicProgress = "todo" | "in-progress" | "done";

export interface SyllabusTopic {
  id: string;
  name: string;
  progress: TopicProgress;
  /** A revision round is due today or earlier. */
  revisionDue: boolean;
  /** Today's plan: "Scheduled 11:15 AM" for a timed slot, "In focus today" otherwise. */
  planTag: string | null;
  subtopics: SyllabusTopic[];
}

export interface SyllabusChapter {
  id: string;
  name: string;
  topics: SyllabusTopic[];
}

export interface SyllabusSubject {
  id: string;
  name: string;
  /** Free text such as "MCAT · May 18". */
  examLabel: string | null;
  examDate: string | null;
  chapters: SyllabusChapter[];
}

const PROGRESS: Record<string, TopicProgress> = {
  not_started: "todo",
  in_progress: "in-progress",
  studied: "done",
  revised: "done",
};

/** The student's syllabus tree with each topic's progress, due revisions and today's plan tags. */
export async function loadSyllabus(): Promise<SyllabusSubject[]> {
  const supabase = await createClient();
  const viewer = getViewer();
  // Only the last two need to know the student's day.
  const day = viewer.then((v) => localDate(new Date(), v.timezone || "UTC"));

  const reads = Promise.all([
    supabase
      .from("subjects")
      .select("id, name, exam_label, exam_date, position")
      .is("archived_at", null)
      .order("position")
      .order("created_at"),
    selectAll((from, to) =>
      supabase.from("chapters").select("id, subject_id, name, position").order("position").order("created_at").order("id").range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from("topics")
        .select("id, chapter_id, parent_topic_id, name, status, position")
        .order("position")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    day.then((today) =>
      selectAll((from, to) =>
        supabase.from("revisions").select("topic_id").is("completed_at", null).lte("due_on", today).order("id").range(from, to),
      ),
    ),
    day.then((today) =>
      supabase
        .from("plan_items")
        .select("topic_id, start_time")
        .eq("plan_date", today)
        .neq("status", "skipped")
        .not("topic_id", "is", null)
        .order("start_time", { nullsFirst: false }),
    ),
  ]);
  const [, [subjects, chapters, topics, due, planned]] = await alongside(viewer, reads);

  const dueTopics = new Set(due.map((r) => r.topic_id));
  const planTags = new Map<string, string>();
  for (const p of must(planned) ?? []) {
    if (!p.topic_id || planTags.has(p.topic_id)) continue;
    planTags.set(p.topic_id, p.start_time ? `Scheduled ${shortTime(p.start_time)}` : "In focus today");
  }

  const allTopics = topics;
  const toTopic = (t: (typeof allTopics)[number]): SyllabusTopic => ({
    id: t.id,
    name: t.name,
    progress: PROGRESS[t.status] ?? "todo",
    revisionDue: dueTopics.has(t.id),
    planTag: planTags.get(t.id) ?? null,
    subtopics: allTopics.filter((s) => s.parent_topic_id === t.id).map(toTopic),
  });

  return (must(subjects) ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    examLabel: s.exam_label,
    examDate: s.exam_date,
    chapters: chapters
      .filter((c) => c.subject_id === s.id)
      .map((c) => ({
        id: c.id,
        name: c.name,
        topics: allTopics.filter((t) => t.chapter_id === c.id && !t.parent_topic_id).map(toTopic),
      })),
  }));
}
