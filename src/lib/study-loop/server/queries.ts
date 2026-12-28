import type { SupabaseClient } from "@supabase/supabase-js";
import { getViewer } from "@/lib/auth/viewer";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { timerFromRow, type OpenSession } from "../session";
import { loadExam, type ExamData } from "./exam";
import { matchDaily, type DailyBlock } from "../daily";
import { loadRoutine, PLAN_DAYS } from "./daily-slot";
import { alongside, must, selectAll } from "./read";
import { actualStart, buildAgenda, buildDaySummary, type AgendaEntry, type DaySummary, type PlanItem, type SlotRun } from "../today";

type Client = SupabaseClient<Database>;

/** One-to-one embeds come back as an object, but older clients type them as arrays; accept both. */
function one<T>(x: T | T[] | null | undefined): T | null {
  return Array.isArray(x) ? (x[0] ?? null) : (x ?? null);
}

export async function loadOpenSession(supabase: Client): Promise<OpenSession | null> {
  const { data } = await supabase
    .from("study_sessions")
    .select(
      "id, technique, segments, started_at, paused_ms, paused_at, ended_at, subject_id, topic_id, plan_item_id, revision_id, subjects(name), topics(name), plan_items(title, mandatory, status)",
    )
    .is("ended_at", null)
    .maybeSingle();
  if (!data) return null;
  const slot = one(data.plan_items);
  return {
    id: data.id,
    timer: timerFromRow(data),
    subjectId: data.subject_id,
    subject: one(data.subjects)?.name ?? null,
    topicId: data.topic_id,
    topic: one(data.topics)?.name ?? null,
    title: slot?.title ?? null,
    planItemId: data.plan_item_id,
    revisionId: data.revision_id,
    mandatory: !!slot?.mandatory && slot.status === "planned",
  };
}

/** The topic's next revision, when it is due by `today`: what "How did it go?" asks about once the session ends. */
export async function dueRevision(supabase: Client, topicId: string | null, today: string): Promise<string | null> {
  if (!topicId) return null;
  const { data } = await supabase
    .from("revisions")
    .select("id, due_on")
    .eq("topic_id", topicId)
    .is("completed_at", null)
    .order("round")
    .limit(1)
    .maybeSingle();
  return data && data.due_on <= today ? data.id : null;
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
  agenda: AgendaEntry[];
  /** Yesterday's plan, to look back on. */
  yesterday: AgendaEntry[];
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
 * Lays the daily routine onto the days up to `through` that it hasn't reached yet, and says whether there is one.
 * Best effort: the schedule still loads if this fails.
 */
export async function fillRoutine(supabase: Client, today: string, through: string): Promise<Routine | null> {
  const { data, error } = await supabase.rpc("fill_routine", { p_today: today, p_through: through });
  if (error) {
    console.warn("fill_routine failed:", error.message);
    return null;
  }
  const r = data as { active: boolean; starts_on?: string; blocks?: number } | null;
  return r?.active && r.starts_on ? { startsOn: r.starts_on, slots: r.blocks ?? 0 } : null;
}

/** What `toPlanItems` reads of a slot. */
export const PLAN_ITEM_COLUMNS =
  "id, plan_date, kind, title, note, start_time, duration_minutes, status, position, mandatory, subject_id, topic_id, subjects(name), topics(name), study_sessions(started_at, ended_at, focus_seconds)";

interface PlanItemRow {
  id: string;
  plan_date: string | null;
  kind: string;
  title: string;
  note: string | null;
  start_time: string | null;
  duration_minutes: number | null;
  status: string;
  position: number;
  mandatory: boolean;
  subject_id: string | null;
  topic_id: string | null;
  subjects: { name: string } | { name: string }[] | null;
  topics: { name: string } | { name: string }[] | null;
  study_sessions: SlotRun[];
}

/** Slots of one or more days, with the ones that stand for a block of the daily routine marked as repeating. */
export function toPlanItems(rows: readonly PlanItemRow[], blocks: readonly DailyBlock[], timeZone: string): (PlanItem & { planDate: string | null })[] {
  const repeating = new Set([...Map.groupBy(rows, (p) => p.plan_date).values()].flatMap((day) => [...matchDaily(day, blocks).keys()]));
  return rows.map((p) => ({
    planDate: p.plan_date,
    id: p.id,
    kind: p.kind as PlanItem["kind"],
    title: p.title,
    note: p.note,
    startTime: p.start_time,
    startedAt: actualStart({ kind: p.kind as PlanItem["kind"], status: p.status as PlanItem["status"] }, p.study_sessions, p.plan_date, timeZone),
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
}

/**
 * The slots Today shows, from yesterday to a week ahead, and the daily routine. The routine is only laid onto the days
 * it hasn't reached yet, about once a day, and the slots are then read again; on every other visit one read is enough.
 */
async function loadDays(supabase: Client, today: string) {
  const through = addDays(today, PLAN_DAYS - 1);
  const readPlan = () => supabase.from("plan_items").select(PLAN_ITEM_COLUMNS).gte("plan_date", addDays(today, -1)).lte("plan_date", through);
  // Best effort: without the routine no slot shows as repeating. Undefined when it couldn't be read.
  const [plan, stored] = await Promise.all([readPlan(), loadRoutine(supabase).catch(() => undefined)]);
  const blocks = stored?.blocks ?? [];
  if (stored === null) return { plan, routine: null, blocks };
  if (stored && stored.filledThrough >= through) return { plan, routine: { startsOn: stored.startsOn, slots: blocks.length }, blocks };
  const routine = await fillRoutine(supabase, today, through);
  return { plan: await readPlan(), routine, blocks };
}

/** Everything the Today screen shows, read in parallel as the signed-in student. */
export async function loadToday(): Promise<TodayData> {
  const supabase = await createClient();
  const signedIn = getViewer();
  const now = new Date();
  const localDay = signedIn.then((v) => localDate(now, v.timezone || "UTC"));

  const reads = Promise.all([
    localDay.then((today) => loadDays(supabase, today)),
    localDay.then((today) => supabase.from("study_sessions").select("focus_seconds, ended_at, plan_item_id").eq("local_date", today)),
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
    localDay.then((today) => supabase.from("daily_targets").select("goal_minutes").eq("day", today).maybeSingle()),
    loadExam(),
  ]);
  const [viewer, [{ plan, routine, blocks }, sessions, subjectRows, openSession, topicRows, target, exam]] = await alongside(signedIn, reads);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(now, timeZone);
  const yesterday = addDays(today, -1);
  const ownGoal = must(target);
  const goalMinutes = ownGoal?.goal_minutes ?? viewer.dailyGoalMinutes;

  const planItems = toPlanItems(must(plan) ?? [], blocks, timeZone);

  const day = buildDaySummary({
    goalMinutes,
    sessions: (must(sessions) ?? []).map((s) => ({
      focusSeconds: s.focus_seconds,
      ended: s.ended_at != null,
      planItemId: s.plan_item_id,
    })),
  });

  const choices = buildChoices(must(subjectRows) ?? [], topicRows);

  return {
    choices,
    timeZone,
    today,
    serverNow: now.getTime(),
    day,
    agenda: buildAgenda(planItems.filter((p) => p.planDate === today), openSession?.planItemId),
    // A slot started before midnight can still be running.
    yesterday: buildAgenda(planItems.filter((p) => p.planDate === yesterday), openSession?.planItemId),
    ahead: Array.from({ length: PLAN_DAYS - 1 }, (_, i) => {
      const date = addDays(today, i + 1);
      return { date, agenda: buildAgenda(planItems.filter((p) => p.planDate === date)) };
    }),
    openSession,
    routine,
    exam,
  };
}
