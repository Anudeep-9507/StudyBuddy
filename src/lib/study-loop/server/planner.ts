import type { DeadlineStatus } from "@/components/ui/DeadlineRow";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import { buildAgenda, type AgendaEntry, type PlanItem } from "../today";
import { loadChoices, type FocusChoice } from "./queries";

type Embedded<T> = T | T[] | null | undefined;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

export interface Todo {
  id: string;
  title: string;
  subject?: string;
  due?: string;
  status: DeadlineStatus;
}

export interface PlannerData {
  date: string;
  today: string;
  timeZone: string;
  goalMinutes: number;
  usualGoalMinutes: number;
  hasOwnGoal: boolean;
  agenda: AgendaEntry[];
  todos: Todo[];
  choices: FocusChoice[];
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** "Due Fri, 5:00 PM" in the student's zone; overdue and soon (within 2 days) are flagged. */
export function describeDue(dueAt: string, now: Date, timeZone: string): { text: string; status: DeadlineStatus } {
  const at = new Date(dueAt);
  const ms = at.getTime() - now.getTime();
  if (ms < 0) {
    const days = Math.floor(-ms / 86_400_000);
    return { text: days ? `Overdue by ${days} ${days === 1 ? "day" : "days"}` : "Overdue today", status: "overdue" };
  }
  const day = at.toLocaleDateString("en-US", { weekday: "short", timeZone });
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  return { text: `Due ${day}, ${time}`, status: ms < 2 * 86_400_000 ? "soon" : "upcoming" };
}

export async function loadPlanner(requested?: string): Promise<PlannerData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const timeZone = viewer.timezone || "UTC";
  const now = new Date();
  const today = localDate(now, timeZone);
  const date = requested && ISO.test(requested) && !Number.isNaN(Date.parse(requested)) ? requested : today;

  const [items, todos, target, choices] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, kind, title, note, start_time, duration_minutes, status, position, subject_id, topic_id, subjects(name), topics(name)")
      .eq("plan_date", date),
    supabase
      .from("plan_items")
      .select("id, title, due_at, status, completed_at, subjects(name)")
      .eq("kind", "task")
      .is("plan_date", null)
      .or(`status.eq.planned,completed_at.gte.${new Date(now.getTime() - 86_400_000).toISOString()}`)
      .order("due_at", { nullsFirst: false })
      .order("created_at"),
    supabase.from("daily_targets").select("goal_minutes").eq("day", date).maybeSingle(),
    loadChoices(supabase),
  ]);

  const planItems: PlanItem[] = (items.data ?? []).map((p) => ({
    id: p.id,
    kind: p.kind as PlanItem["kind"],
    title: p.title,
    note: p.note,
    startTime: p.start_time,
    durationMinutes: p.duration_minutes,
    status: p.status as PlanItem["status"],
    position: p.position,
    subjectId: p.subject_id,
    subject: one(p.subjects)?.name ?? null,
    topicId: p.topic_id,
    topic: one(p.topics)?.name ?? null,
  }));

  const todoRows: Todo[] = (todos.data ?? []).map((t) => {
    const due = t.due_at ? describeDue(t.due_at, now, timeZone) : null;
    return {
      id: t.id,
      title: t.title,
      subject: one(t.subjects)?.name ?? undefined,
      due: due?.text,
      status: t.status === "done" ? "done" : (due?.status ?? "upcoming"),
    };
  });

  return {
    date,
    today,
    timeZone,
    goalMinutes: target.data?.goal_minutes ?? viewer.dailyGoalMinutes,
    usualGoalMinutes: viewer.dailyGoalMinutes,
    hasOwnGoal: target.data != null,
    agenda: buildAgenda(planItems),
    todos: todoRows,
    choices,
  };
}

