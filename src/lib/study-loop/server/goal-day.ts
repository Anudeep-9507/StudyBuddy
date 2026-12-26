import "server-only";
import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { buildGoalDays, LOOK_BACK_DAYS, type GoalDays } from "../goal-day";
import { parseSegments, toTechnique } from "../session";
import { isBreakSlot } from "../timer";
import { loadNoticeData } from "./notices";

type Embedded<T> = T | T[] | null;
const one = <T,>(x: Embedded<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : x);

/** Today, the last day worth looking back on and what comes next, for Buddy's snapshot of the goal. Null when it can't be read. */
export const loadGoalDays = cache(async (): Promise<GoalDays | null> => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(), timeZone);
  const from = addDays(today, -LOOK_BACK_DAYS);
  const [sessions, slots, targets, notices] = await Promise.all([
    supabase.from("study_sessions").select("local_date, focus_seconds, ended_at, technique, segments, subjects(name), plan_items(title)").gte("local_date", from).lte("local_date", today),
    supabase
      .from("plan_items")
      .select("id, plan_date, kind, title, start_time, duration_minutes, status, position, subject_id, topic_id")
      .gte("plan_date", from)
      .lte("plan_date", addDays(today, 1)),
    supabase.from("daily_targets").select("day, goal_minutes").gte("day", from).lte("day", today),
    loadNoticeData(),
  ]);
  const error = sessions.error ?? slots.error ?? targets.error;
  if (error) {
    console.warn("loading the goal's days failed:", error.message);
    return null;
  }
  const goals = new Map(targets.data!.map((t) => [t.day, t.goal_minutes]));
  return buildGoalDays({
    timeZone,
    today,
    goalOf: (day) => goals.get(day) ?? viewer.dailyGoalMinutes,
    sessions: sessions.data!.map((s) => ({
      day: s.local_date,
      focusSeconds: s.focus_seconds,
      ended: s.ended_at != null,
      about: one(s.subjects)?.name ?? one(s.plan_items)?.title ?? null,
      isBreak: isBreakSlot({ technique: toTechnique(s.technique), segments: parseSegments(s.segments) }),
    })),
    slots: slots.data!.map((s) => ({
      id: s.id,
      day: s.plan_date!,
      kind: s.kind,
      title: s.title,
      startTime: s.start_time,
      minutes: s.duration_minutes,
      status: s.status,
      position: s.position,
      subjectId: s.subject_id,
      topicId: s.topic_id,
    })),
    revisionsDue: notices.revisions.length,
  });
});
