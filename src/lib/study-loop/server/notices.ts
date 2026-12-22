import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import type { NoticeData } from "../notices";
import { loadOpenSession } from "./queries";

type Embedded<T> = T | T[] | null;
const nameOf = (x: Embedded<{ name: string }>) => (Array.isArray(x) ? x[0]?.name : x?.name) ?? "Topic";

/** What the bell shows on every screen: slots still to start, revisions due, and the running timer. */
export async function loadNoticeData(): Promise<NoticeData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const now = Date.now();
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(now), timeZone);
  const [slots, revisions, session] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, title, plan_date, start_time, duration_minutes")
      .gte("plan_date", today)
      .lte("plan_date", addDays(today, 1))
      .eq("status", "planned")
      .not("start_time", "is", null),
    supabase.from("revisions").select("topic_id, due_on, topics(name)").is("completed_at", null).lte("due_on", today).order("due_on"),
    loadOpenSession(supabase),
  ]);
  // One line per topic, however many of its rounds are due.
  const topics = new Map((revisions.data ?? []).toReversed().map((r) => [r.topic_id, { topic: nameOf(r.topics), dueOn: r.due_on }]));
  return {
    timeZone,
    serverNow: now,
    slots: (slots.data ?? []).flatMap((s) =>
      s.plan_date && s.start_time
        ? [{ id: s.id, title: s.title, date: s.plan_date, startTime: s.start_time, durationMinutes: s.duration_minutes }]
        : [],
    ),
    revisions: [...topics.values()].sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    session,
  };
}
