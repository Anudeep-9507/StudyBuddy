import type { SupabaseClient } from "@supabase/supabase-js";
import { getViewer } from "@/lib/auth/viewer";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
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
      "id, technique, segments, started_at, paused_ms, paused_at, ended_at, subject_id, topic_id, plan_item_id, revision_id, subjects(name), topics(name), plan_items(title)",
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
    title: one(data.plan_items)?.title ?? null,
    planItemId: data.plan_item_id,
    revisionId: data.revision_id,
  };
}

/** The open session and the server's clock, for the top bar to share with every screen (see FocusSync). */
export async function loadSharedFocus(): Promise<{ open: OpenSession | null; serverNow: number }> {
  const open = await loadOpenSession(await createClient());
  return { open, serverNow: Date.now() };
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

export interface TodayData {
  timeZone: string;
  today: string;
  serverNow: number;
  day: DaySummary;
  /** Today's goal was already set, so it stays until tomorrow. */
  goalSet: boolean;
  agenda: AgendaEntry[];
  /** The plan for the next six days. */
  ahead: { date: string; agenda: AgendaEntry[] }[];
  openSession: OpenSession | null;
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
  // Before the plan is read, so the routine's slots show on the days it just reached.
  const routine = await fillRoutine(supabase, today);

  const [plan, sessions, history, subjectRows, openSession, topicRows, target, exam, daily] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, plan_date, kind, title, note, start_time, duration_minutes, status, position, mandatory, subject_id, topic_id, subjects(name), topics(name)")
      .gte("plan_date", today)
      .lte("plan_date", addDays(today, PLAN_DAYS - 1)),
    supabase.from("study_sessions").select("focus_seconds, ended_at, plan_item_id").eq("local_date", today),
    supabase.from("daily_progress").select("day, focus_minutes, goal_minutes, mandatory_left").gte("day", addDays(today, -400)).lt("day", today),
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

  const historyDays = (must(history) ?? []).map((d) => ({
    day: d.day as string,
    focusMinutes: Number(d.focus_minutes) || 0,
    goalMinutes: Number(d.goal_minutes) || 0,
    mandatoryLeft: Number(d.mandatory_left) || 0,
  }));

  const day = buildDaySummary({
    now,
    timeZone,
    goalMinutes,
    sessions: (must(sessions) ?? []).map((s) => ({
      focusSeconds: s.focus_seconds,
      ended: s.ended_at != null,
      planItemId: s.plan_item_id,
    })),
    history: historyDays,
    mandatoryLeft: planItems.filter((p) => p.planDate === today && p.mandatory && p.status !== "done").length,
  });

  const choices = buildChoices(must(subjectRows) ?? [], topicRows);

  return {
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
    openSession,
    routine,
    exam,
  };
}
