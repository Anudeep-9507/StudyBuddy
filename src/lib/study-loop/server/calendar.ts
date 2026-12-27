import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { CalendarEntry } from "../calendar";
import { localDate, type ISODate } from "../dates";
import { DEFAULT_LADDER } from "../ladder";
import { alongside, must, selectAll } from "./read";

export interface CalendarTopic {
  id: string;
  name: string;
  subjectId: string;
  chapter: string;
  /** A subtopic, listed right after its topic. */
  sub: boolean;
}

export interface CalendarData {
  today: ISODate;
  /** `ladder` is the subject's revision schedule, as on the Revision page: day offsets for rounds 1..n. */
  subjects: { id: string; name: string; ladder: number[] }[];
  /** Topics of live subjects in syllabus order. */
  topics: CalendarTopic[];
  entries: CalendarEntry[];
}

type Embedded<T> = T | T[] | null | undefined;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

interface RevisionRow {
  id: string;
  topic_id: string;
  round: number;
  total_rounds: number;
  due_on: string;
  completed_at: string | null;
  topics: Embedded<{ name: string; chapters: Embedded<{ subject_id: string; subjects: Embedded<{ name: string }> }> }>;
}

/** Every revision round of the student (open ones on their due day, revised ones on the day they were revised). */
export async function loadCalendar(): Promise<CalendarData> {
  const supabase = await createClient();
  const reads = Promise.all([
    supabase.from("subjects").select("id, name, revision_ladder").is("archived_at", null).order("position").order("created_at"),
    selectAll((from, to) => supabase.from("chapters").select("id, subject_id, name").order("position").order("created_at").order("id").range(from, to)),
    selectAll((from, to) =>
      supabase.from("topics").select("id, chapter_id, parent_topic_id, name").order("position").order("created_at").order("id").range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from("revisions")
        .select("id, topic_id, round, total_rounds, due_on, completed_at, topics(name, chapters(subject_id, subjects(name)))")
        .order("due_on")
        .order("round")
        .order("id")
        .range(from, to),
    ),
  ]);
  const [viewer, [subjects, chapters, topics, revisions]] = await alongside(getViewer(), reads);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(), timeZone);

  const subjectRows = must(subjects) ?? [];
  const liveSubjects = new Set(subjectRows.map((s) => s.id));

  const entries: CalendarEntry[] = (revisions as RevisionRow[]).map((r) => {
    const topic = one(r.topics);
    const chapter = one(topic?.chapters);
    return {
      id: r.id,
      topicId: r.topic_id,
      topic: topic?.name ?? "Topic",
      subjectId: chapter?.subject_id ?? null,
      subject: one(chapter?.subjects)?.name ?? null,
      round: r.round,
      totalRounds: r.total_rounds,
      date: r.completed_at ? localDate(new Date(r.completed_at), timeZone) : r.due_on,
      done: r.completed_at !== null,
    };
  });

  return {
    today,
    subjects: subjectRows.map((s) => ({ id: s.id, name: s.name, ladder: s.revision_ladder?.length ? s.revision_ladder : [...DEFAULT_LADDER] })),
    topics: chapters
      .filter((c) => liveSubjects.has(c.subject_id))
      .flatMap((c) => {
        const entry = (t: (typeof topics)[number], sub: boolean): CalendarTopic => ({ id: t.id, name: t.name, subjectId: c.subject_id, chapter: c.name, sub });
        return topics
          .filter((t) => t.chapter_id === c.id && !t.parent_topic_id)
          .flatMap((t) => [entry(t, false), ...topics.filter((s) => s.parent_topic_id === t.id).map((s) => entry(s, true))]);
      }),
    entries,
  };
}
