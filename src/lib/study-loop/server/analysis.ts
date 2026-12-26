import "server-only";
import { aimWords } from "@/lib/aim-words";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import {
  buildBars,
  byPart,
  bySubject,
  dayFrom,
  nextSteps,
  periodBefore,
  periodOf,
  QUIET_LOOK_BACK,
  secondsByHour,
  VIEWS,
  type Analysis,
  type AnalysisView,
  type FocusSession,
  type NextStep,
} from "../analysis";
import { addDays, daysBetween, localDate, type ISODate } from "../dates";
import { loadExam } from "./exam";
import { loadNoticeData } from "./notices";
import { must, selectAll } from "./read";

type Embedded<T> = T | T[] | null;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

/** Everything the Analysis page shows for the day, week, month or year in its address. */
export async function loadAnalysis(query: { view?: string; day?: string }): Promise<Analysis> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(), timeZone);
  const view: AnalysisView = VIEWS.find((v) => v === query.view) ?? "week";
  const day = dayFrom(query.day, today);
  const period = periodOf(view, day);
  const before = periodBefore(view, period);
  const current = period.from <= today && today <= period.to;
  // Instants around the period, wide enough for every time zone; the exact days are picked below.
  const since = `${addDays(period.from, -1)}T00:00:00Z`;
  const until = `${addDays(period.to, 2)}T00:00:00Z`;
  const inPeriod = (at: string | null) => {
    const d = at && localDate(new Date(at), timeZone);
    return !!d && d >= period.from && d <= period.to;
  };

  const [rows, progress, first, slots, topics, revisions, goal, next] = await Promise.all([
    selectAll((from, to) =>
      supabase
        .from("study_sessions")
        .select("id, local_date, started_at, focus_seconds, subjects(name), plan_items(title)")
        .gte("local_date", period.from)
        .lte("local_date", period.to)
        .gt("focus_seconds", 0)
        .order("started_at")
        .order("id")
        .range(from, to),
    ),
    // Each day keeps the goal it had.
    selectAll((from, to) => supabase.from("daily_progress").select("day, focus_minutes, goal_minutes").gte("day", before.from).lte("day", period.to).order("day").range(from, to)),
    supabase.from("study_sessions").select("local_date").gt("focus_seconds", 0).order("local_date").limit(1).maybeSingle(),
    // Breaks and skipped slots aren't study, and slots still to come aren't missed.
    selectAll((from, to) =>
      supabase
        .from("plan_items")
        .select("id, status")
        .gte("plan_date", period.from)
        .lte("plan_date", period.to < today ? period.to : today)
        .neq("kind", "break")
        .neq("status", "skipped")
        .order("id")
        .range(from, to),
    ),
    selectAll((from, to) => supabase.from("topics").select("id, studied_at").gte("studied_at", since).lt("studied_at", until).order("id").range(from, to)),
    selectAll((from, to) => supabase.from("revisions").select("id, completed_at").gte("completed_at", since).lt("completed_at", until).order("id").range(from, to)),
    view === "day" ? supabase.from("daily_targets").select("goal_minutes").eq("day", day).maybeSingle() : null,
    current ? loadNext(today, timeZone) : [],
  ]);

  // Only the hours of a day need to know where its pauses were.
  const spans = new Map<string, { from: number; to: number }[]>();
  if (view === "day" && rows.length) {
    const { data } = await supabase.from("study_spans").select("session_id, started_at, ended_at").in("session_id", rows.map((r) => r.id));
    for (const s of data ?? []) if (s.session_id) spans.set(s.session_id, [...(spans.get(s.session_id) ?? []), { from: Date.parse(s.started_at), to: Date.parse(s.ended_at) }]);
  }
  const sessions: FocusSession[] = rows.map((r) => ({
    day: r.local_date,
    startedAt: Date.parse(r.started_at),
    focusSeconds: r.focus_seconds,
    about: one(r.subjects)?.name ?? one(r.plan_items)?.title ?? null,
    spans: spans.get(r.id),
  }));

  const goals = new Map(progress.map((p) => [p.day, p.goal_minutes ?? viewer.dailyGoalMinutes]));
  const goalOf = (d: ISODate) => goals.get(d) ?? viewer.dailyGoalMinutes;
  const firstDay = must(first)?.local_date ?? null;
  const last = current ? today : period.to;
  const sumTo = (to: ISODate) => progress.reduce((n, p) => (p.day && p.day >= before.from && p.day <= to ? n + (p.focus_minutes ?? 0) : n), 0);
  const same = addDays(before.from, daysBetween(period.from, last));
  const totalMinutes = Math.floor(sessions.reduce((n, s) => n + s.focusSeconds, 0) / 60);
  const start = firstDay && firstDay > period.from ? firstDay : period.from;
  const words = aimWords(viewer.aim);
  const bars = buildBars({ view, period, today, timeZone, sessions, goalOf });
  return {
    view,
    day,
    period,
    today,
    current,
    first: firstDay,
    totalMinutes,
    before: firstDay && firstDay <= before.to ? { whole: sumTo(before.to), same: sumTo(current && same < before.to ? same : before.to) } : null,
    perDayMinutes: Math.round(totalMinutes / Math.max(1, daysBetween(start, last) + 1)),
    goalMinutes: goal ? (must(goal)?.goal_minutes ?? goalOf(day)) : viewer.dailyGoalMinutes,
    goalDays: progress.filter((p) => p.day && p.day >= period.from && (p.goal_minutes ?? 0) > 0 && (p.focus_minutes ?? 0) >= (p.goal_minutes ?? 0)).length,
    bars,
    subjects: bySubject(sessions),
    parts: byPart(secondsByHour(sessions, timeZone)),
    slots: { done: slots.filter((s) => s.status === "done").length, planned: slots.length },
    topicsDone: topics.filter((t) => inPeriod(t.studied_at)).length,
    revisionsDone: revisions.filter((r) => inPeriod(r.completed_at)).length,
    next,
    words,
  };
}

/** What is worth doing now, whichever period is on show. */
async function loadNext(today: ISODate, timeZone: string): Promise<NextStep[]> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const [notices, { plan }, subjects, open, recent] = await Promise.all([
    loadNoticeData(),
    loadExam(),
    supabase.from("subjects").select("id, name, created_at").is("archived_at", null),
    selectAll((from, to) =>
      supabase.from("topics").select("id, chapters(subject_id)").in("status", ["not_started", "in_progress"]).is("parent_topic_id", null).order("id").range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from("study_sessions")
        .select("id, subject_id, local_date")
        .gte("local_date", addDays(today, -QUIET_LOOK_BACK))
        .gt("focus_seconds", 0)
        .not("subject_id", "is", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  const active = must(subjects) ?? [];
  const lastFocus = new Map<string, ISODate>();
  for (const s of recent) if (s.subject_id && s.local_date > (lastFocus.get(s.subject_id) ?? "")) lastFocus.set(s.subject_id, s.local_date);
  const left = new Map<string, number>();
  for (const t of open) {
    const subject = one(t.chapters)?.subject_id;
    if (subject) left.set(subject, (left.get(subject) ?? 0) + 1);
  }
  const working = active.filter((s) => left.has(s.id));
  return nextSteps({
    today,
    words: aimWords(viewer.aim),
    revisions: notices.revisions,
    subjects: working.map((s) => ({ name: s.name, since: localDate(new Date(s.created_at), timeZone), lastFocus: lastFocus.get(s.id) ?? null })),
    aim: plan?.status === "set" && plan.exam.date ? { name: plan.exam.name, date: plan.exam.date } : null,
    topicsLeft: working.reduce((n, s) => n + (left.get(s.id) ?? 0), 0),
  });
}
