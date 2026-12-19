import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { TopicStatus } from "@/components/ui/SubjectItem";
import { localDate } from "../dates";

export interface SyllabusTopic {
  id: string;
  name: string;
  status: TopicStatus;
  subtopics: SyllabusTopic[];
}

export interface SyllabusChapter {
  id: string;
  name: string;
  topics: SyllabusTopic[];
  coverage: { total: number; studied: number; revised: number; unit: "topics" };
}

export interface SyllabusSubject {
  id: string;
  name: string;
  chapters: SyllabusChapter[];
  coverage: { total: number; studied: number; revised: number; unit: "chapters" | "topics" };
}

/** The student's syllabus tree with each topic's status, including "Revision due" from open rounds. */
export async function loadSyllabus(): Promise<SyllabusSubject[]> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  const [subjects, chapters, topics, due] = await Promise.all([
    supabase.from("subjects").select("id, name, position").is("archived_at", null).order("position").order("created_at"),
    supabase.from("chapters").select("id, subject_id, name, position").order("position").order("created_at"),
    supabase.from("topics").select("id, chapter_id, parent_topic_id, name, status, position").order("position").order("created_at"),
    supabase.from("revisions").select("topic_id").is("completed_at", null).lte("due_on", today),
  ]);

  const dueTopics = new Set((due.data ?? []).map((r) => r.topic_id));
  const statusOf = (t: { id: string; status: string }): TopicStatus =>
    dueTopics.has(t.id) ? "due" : t.status === "revised" ? "revised" : t.status === "studied" ? "studied" : "not-started";

  const allTopics = topics.data ?? [];
  const toTopic = (t: (typeof allTopics)[number]): SyllabusTopic => ({
    id: t.id,
    name: t.name,
    status: statusOf(t),
    subtopics: allTopics.filter((s) => s.parent_topic_id === t.id).map(toTopic),
  });

  return (subjects.data ?? []).map((s) => {
    const chs: SyllabusChapter[] = (chapters.data ?? [])
      .filter((c) => c.subject_id === s.id)
      .map((c) => {
        const top = allTopics.filter((t) => t.chapter_id === c.id && !t.parent_topic_id);
        return {
          id: c.id,
          name: c.name,
          topics: top.map(toTopic),
          coverage: {
            total: top.length,
            studied: top.filter((t) => t.status !== "not_started").length,
            revised: top.filter((t) => t.status === "revised").length,
            unit: "topics" as const,
          },
        };
      });
    const filled = chs.filter((c) => c.coverage.total > 0);
    return {
      id: s.id,
      name: s.name,
      chapters: chs,
      coverage: {
        total: chs.length,
        studied: filled.filter((c) => c.coverage.studied === c.coverage.total).length,
        revised: filled.filter((c) => c.coverage.revised === c.coverage.total).length,
        unit: "chapters" as const,
      },
    };
  });
}
