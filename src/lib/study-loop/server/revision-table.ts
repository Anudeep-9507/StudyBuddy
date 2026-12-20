import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import { DEFAULT_LADDER } from "../ladder";
import { must, selectAll } from "./read";
import { nextRep, sortRows, subjectTone, type RevisionRow, type RevisionSubject } from "../revision-table";

type Embedded<T> = T | T[] | null | undefined;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));
const many = <T,>(x: Embedded<T>): T[] => (Array.isArray(x) ? x : x ? [x] : []);

export interface RevisionTableData {
  today: ISODate;
  ladder: number[];
  subjects: RevisionSubject[];
  rows: RevisionRow[];
}

/** Every studied topic with its spaced reps, for the Revision table. */
export async function loadRevisionTable(): Promise<RevisionTableData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  const [profile, subjectsRes, topicsRes] = await Promise.all([
    supabase.from("profiles").select("revision_ladder").eq("id", viewer.id).maybeSingle(),
    supabase.from("subjects").select("id, name").is("archived_at", null).order("position").order("created_at"),
    selectAll((from, to) =>
      supabase
        .from("topics")
        .select("id, name, note, studied_at, chapters(subject_id), revisions(id, round, due_on, completed_at)")
        .not("studied_at", "is", null)
        .order("id")
        .range(from, to),
    ),
  ]);

  const subjects: RevisionSubject[] = (must(subjectsRes) ?? []).map((s, i) => ({ id: s.id, name: s.name, tone: subjectTone(i) }));
  const byId = new Map(subjects.map((s) => [s.id, s]));

  const rows: RevisionRow[] = [];
  for (const t of topicsRes) {
    const subject = byId.get(one(t.chapters)?.subject_id ?? "");
    const revs = many(t.revisions);
    if (!subject || !revs.length) continue;
    const reps = revs
      .map((r) => ({ id: r.id, round: r.round, dueOn: r.due_on, done: r.completed_at !== null }))
      .sort((a, b) => a.round - b.round);
    rows.push({
      topicId: t.id,
      topic: t.name,
      subjectId: subject.id,
      subject: subject.name,
      tone: subject.tone,
      learnedOn: localDate(new Date(t.studied_at as string), viewer.timezone || "UTC"),
      note: t.note,
      reps,
      ...nextRep(reps, today),
    });
  }

  return { today, ladder: must(profile)?.revision_ladder ?? [...DEFAULT_LADDER], subjects, rows: sortRows(rows) };
}
