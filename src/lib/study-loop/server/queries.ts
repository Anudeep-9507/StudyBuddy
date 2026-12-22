import type { SupabaseClient } from "@supabase/supabase-js";
import { getViewer } from "@/lib/auth/viewer";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { buildRevisionInbox, type OpenRevision, type RevisionInbox } from "../revisions";
import { timerFromRow, type OpenSession } from "../session";
import { loadExam, type ExamData } from "./exam";
import { matchDaily } from "../daily";
import { loadRoutine, PLAN_DAYS } from "./daily-slot";
import { must, selectAll } from "./read";
import { buildAgenda, buildDaySummary, type AgendaEntry, type DaySummary, type PlanItem } from "../today";

type Client = SupabaseClient<Database>;

/** One-to-one embeds come back as an object, but older clients type them as arrays; accept both. */
function one<T>(x: T | T[] | null | undefined): T | null {
  return Array.isArray(x) ? (x[0] ?? null) : (x ?? null);
}

export async function loadOpenSession(supabase: Client): Promise<OpenSession | null> {
  const { data } = await supabase
    .from("study_sessions")
    .select(
      "id, technique, segments, started_at, paused_ms, paused_at, ended_at, subject_id, topic_id, plan_item_id, revision_id, subjects(name), topics(name)",
    )
    .is("ended_at", null)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    timer: timerFromRow(data),
    subjectId: data.subject_id,
    subject: one(data.subjects)?.name ?? null,
    topicId: data.topic_id,
    topic: one(data.topics)?.name ?? null,
    planItemId: data.plan_item_id,
    revisionId: data.revision_id,
  };
}

/** The open session and the server's clock, for the top bar to share with every screen (see FocusSync). */
export async function loadSharedFocus(): Promise<{ open: OpenSession | null; serverNow: number }> {
  const open = await loadOpenSession(await createClient());
  return { open, serverNow: Date.now() };
}

export interface WeekSubject {
  id: string;
  name: string;
  coverage: { total: number; studied: number; revised: number; unit: "chapters" | "topics" };
}

/** Subjects with their topics (chapter-qualified), for the timer's subject picker. */
export interface FocusChoice {
  id: string;
  name: string;
  topics: { id: string; name: string }[];
}

type TopicChoiceRow = {
  id: string;
  name: string;
  chapters: { name: string; subject_id: string; position: number } | { name: string; subject_id: string; position: number }[] | null;
};

export function buildChoices(subjects: { id: string; name: string }[], topics: TopicChoiceRow[]): FocusChoice[] {
  return subjects.map((s) => ({
    id: s.id,
    name: s.name,
    topics: topics
      .map((t) => ({ t, c: one(t.chapters) }))
      .filter(({ c }) => c?.subject_id === s.id)
      .sort((a, b) => (a.c?.position ?? 0) - (b.c?.position ?? 0))
      .map(({ t, c }) => ({ id: t.id, name: `${c?.name ?? ""} \u00b7 ${t.name}` })),
  }));
}

/** Subjects and topics for pickers. */
export async function loadChoices(supabase: Client): Promise<FocusChoice[]> {
  const [subjects, topics] = await Promise.all([
    supabase.from("subjects").select("id, name").is("archived_at", null).order("position").order("created_at"),
    supabase.from("topics").select("id, name, chapters(name, subject_id, position)").order("position"),
  ]);
  return buildChoices(subjects.data ?? [], topics.data ?? []);
}

/** Days that can be planned from Today, counting today. */

export interface TodayData {
  viewerName: string;
  timeZone: string;
  today: string;
  serverNow: number;
  day: DaySummary;
  /** Today's goal was already set, so it stays until tomorrow. */
  goalSet: boolean;
  agenda: AgendaEntry[];
  /** The plan for the next six days. */
  ahead: { date: string; agenda: AgendaEntry[] }[];
  inbox: RevisionInbox;
  openSession: OpenSession | null;
  week: { minutes: number; days: number; goalDays: number; subjects: WeekSubject[] };
  choices: FocusChoice[];
  /** The daily routine, when the student repeats a schedule every day. */
  routine: Routine | null;
  exam: ExamData;
}

export interface Routine {
  /** The first day it repeats on. */
  startsOn: string;
  /** How many slots it lays onto each day. */
  slots: number;
}

/**
 * Lays the daily routine onto the days Today shows that it hasn't reached yet, and says whether there is one.
 * Best effort: Today still loads if this fails.
 */
async function fillRoutine(supabase: Client, today: string): Promise<Routine | null> {
  const { data, error } = await supabase.rpc("fill_routine", { p_today: today, p_through: addDays(today, PLAN_DAYS - 1) });
  if (error) {
    console.warn("fill_routine failed:", error.message);
    return null;
  }
  const r = data as { active: boolean; starts_on?: string; blocks?: number } | null;
  return r?.active && r.starts_on ? { startsOn: r.starts_on, slots: r.blocks ?? 0 } : null;
}

/** Everything the Today screen shows, read in parallel as the signed-in student. */
export async function loadToday(): Promise<TodayData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const now = new Date();
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(now, timeZone);
  const weekStart = addDays(today, -6);
  // Before the plan is read, so the routine's slots show on the days it just reached.
  const routine = await fillRoutine(supabase, today);

  const [plan, revisions, sessions, history, coverage, subjectRows, openSession, topicRows, target, exam, daily] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, plan_date, kind, title, note, start_time, duration_minutes, status, position, mandatory, subject_id, topic_id, subjects(name), topics(name)")
      .gte("plan_date", today)
      .lte("plan_date", addDays(today, PLAN_DAYS - 1)),
    supabase
      .from("revisions")
      .select("id, topic_id, round, total_rounds, due_on, topics(name, chapters(subject_id, subjects(name)))")
      .is("completed_at", null)
      .lte("due_on", addDays(today, 30))
      .order("due_on"),
    supabase.from("study_sessions").select("focus_seconds, ended_at, plan_item_id").eq("local_date", today),
    supabase.from("daily_progress").select("day, focus_minutes, goal_minutes, mandatory_left").gte("day", addDays(today, -400)).lt("day", today),
    supabase.from("subject_coverage").select("subject_id, chapters_total, chapters_studied, chapters_revised, topics_total, topics_studied, topics_revised"),
    supabase.from("subjects").select("id, name, position").is("archived_at", null).order("position").order("created_at"),
    loadOpenSession(supabase),
    selectAll((from, to) =>
      supabase
        .from("topics")
        .select("id, name, parent_topic_id, chapters(name, subject_id, position)")
        .order("position")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    supabase.from("daily_targets").select("goal_minutes").eq("day", today).maybeSingle(),
    loadExam(),
    // Best effort, like filling it: without it no slot shows as repeating.
    routine ? loadRoutine(supabase).catch(() => null) : null,
  ]);
  const ownGoal = must(target);
  const goalMinutes = ownGoal?.goal_minutes ?? viewer.dailyGoalMinutes;

  const planRows = must(plan) ?? [];
  const repeating = new Set(
    [...new Set(planRows.map((p) => p.plan_date))].flatMap((d) => [
      ...matchDaily(planRows.filter((p) => p.plan_date === d), daily?.blocks ?? []).keys(),
    ]),
  );
  const planItems: (PlanItem & { planDate: string | null })[] = planRows.map((p) => ({
    planDate: p.plan_date,
    id: p.id,
    kind: p.kind as PlanItem["kind"],
    title: p.title,
    note: p.note,
    startTime: p.start_time,
    durationMinutes: p.duration_minutes,
    status: p.status as PlanItem["status"],
    position: p.position,
    mandatory: p.mandatory,
    repeatsDaily: repeating.has(p.id),
    subjectId: p.subject_id,
    subject: one(p.subjects)?.name ?? null,
    topicId: p.topic_id,
    topic: one(p.topics)?.name ?? null,
  }));

  const open: OpenRevision[] = (must(revisions) ?? []).map((r) => {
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
  });

  const historyDays = (must(history) ?? []).map((d) => ({
    day: d.day as string,
    focusMinutes: Number(d.focus_minutes) || 0,
    goalMinutes: Number(d.goal_minutes) || 0,
    mandatoryLeft: Number(d.mandatory_left) || 0,
  }));

  const day = buildDaySummary({
    now,
    timeZone,
    name: viewer.name,
    goalMinutes,
    sessions: (must(sessions) ?? []).map((s) => ({
      focusSeconds: s.focus_seconds,
      ended: s.ended_at != null,
      planItemId: s.plan_item_id,
    })),
    history: historyDays,
    mandatoryLeft: planItems.filter((p) => p.planDate === today && p.mandatory && p.status !== "done").length,
  });

  const thisWeek = historyDays.filter((d) => d.day >= weekStart);
  const weekMinutes = thisWeek.reduce((n, d) => n + d.focusMinutes, 0) + day.doneMinutes;
  const weekDays = thisWeek.filter((d) => d.focusMinutes > 0).length + (day.doneMinutes > 0 ? 1 : 0);
  const goalDays =
    thisWeek.filter((d) => d.goalMinutes > 0 && d.focusMinutes >= d.goalMinutes).length +
    (day.status === "done" && day.doneMinutes > 0 ? 1 : 0);

  const coverageById = new Map((must(coverage) ?? []).map((c) => [c.subject_id, c]));
  const subjects: WeekSubject[] = (must(subjectRows) ?? []).map((s) => {
    const c = coverageById.get(s.id);
    const chapters = Number(c?.chapters_total) || 0;
    const byChapters = chapters > 0 && chapters <= 40;
    return {
      id: s.id,
      name: s.name,
      coverage: byChapters
        ? { total: chapters, studied: Number(c?.chapters_studied) || 0, revised: Number(c?.chapters_revised) || 0, unit: "chapters" as const }
        : { total: Number(c?.topics_total) || 0, studied: Number(c?.topics_studied) || 0, revised: Number(c?.topics_revised) || 0, unit: "topics" as const },
    };
  });

  const choices = buildChoices(subjectRows.data ?? [], topicRows);

  return {
    viewerName: viewer.name,
    choices,
    timeZone,
    today,
    serverNow: now.getTime(),
    day,
    goalSet: ownGoal != null,
    agenda: buildAgenda(planItems.filter((p) => p.planDate === today), openSession?.planItemId),
    ahead: Array.from({ length: PLAN_DAYS - 1 }, (_, i) => {
      const date = addDays(today, i + 1);
      return { date, agenda: buildAgenda(planItems.filter((p) => p.planDate === date)) };
    }),
    inbox: buildRevisionInbox(open, today),
    openSession,
    week: { minutes: weekMinutes, days: weekDays, goalDays, subjects },
    routine,
    exam,
  };
}
