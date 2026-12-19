import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate, relativeDay } from "../dates";
import { buildRevisionCalendar, type DoneRevision, type OpenRevision, type RevisionCalendar } from "../revisions";

type Embedded<T> = T | T[] | null | undefined;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

interface Row {
  id: string;
  topic_id: string;
  round: number;
  total_rounds: number;
  due_on: string;
  topics: Embedded<{ name: string; chapters: Embedded<{ subject_id: string; subjects: Embedded<{ name: string }> }> }>;
}

function toOpen(r: Row): OpenRevision {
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
    dueOn: r.due_on,
  };
}

const COLUMNS = "id, topic_id, round, total_rounds, due_on, completed_at, outcome, topics(name, chapters(subject_id, subjects(name)))";

export async function loadRevisionCalendar(): Promise<RevisionCalendar & { today: string }> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(), timeZone);
  const since = new Date(Date.now() - 31 * 86_400_000).toISOString();

  const [open, done] = await Promise.all([
    supabase.from("revisions").select(COLUMNS).is("completed_at", null).lte("due_on", addDays(today, 60)).order("due_on"),
    supabase.from("revisions").select(COLUMNS).gte("completed_at", since).order("completed_at", { ascending: false }),
  ]);

  const doneRows: DoneRevision[] = (done.data ?? []).map((r) => ({
    ...toOpen(r as Row),
    completedOn: localDate(new Date(r.completed_at as string), timeZone),
    outcome: (r.outcome as DoneRevision["outcome"]) ?? null,
  }));

  return { today, ...buildRevisionCalendar((open.data ?? []).map((r) => toOpen(r as Row)), doneRows, today, relativeDay) };
}
