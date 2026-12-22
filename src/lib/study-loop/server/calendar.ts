import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import type { CalendarEntry } from "../calendar";
import { localDate, type ISODate } from "../dates";
import { DEFAULT_LADDER } from "../ladder";
import { must, selectAll } from "./read";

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
  /** The student's revision ladder (profiles.revision_ladder): day offsets for rounds 1..n. */
  ladder: number[];
  subjects: { id: string; name: string }[];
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
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(), timeZone);

  const [profile, subjects, chapters, topics, revisions] = await Promise.all([
    supabase.from("profiles").select("revision_ladder").eq("id", viewer.id).maybeSingle(),
    supabase.from("subjects").select("id, name").is("archived_at", null).order("position").order("created_at"),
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

  const liveSubjects = new Set((must(subjects) ?? []).map((s) => s.id as string));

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

  const ladder = (must(profile)?.revision_ladder as number[] | null | undefined) ?? [...DEFAULT_LADDER];

  return {
    today,
    ladder: ladder.length ? ladder : [...DEFAULT_LADDER],
    subjects: (subjects.data ?? []).map((s) => ({ id: s.id as string, name: s.name as string })),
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
