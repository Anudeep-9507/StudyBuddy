import "server-only";
import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { readFriendInvites } from "@/lib/rooms/reads";
import { addDays, localDate } from "../dates";
import type { NoticeData } from "../notices";
import { justFrozen, justGranted } from "../streak";
import { loadOpenSession } from "./queries";
import { loadStreak } from "./streak";

type Embedded<T> = T | T[] | null;
const nameOf = (x: Embedded<{ name: string }>, missing = "Topic") => (Array.isArray(x) ? x[0]?.name : x?.name) ?? missing;

/** The student's today and the revision rounds open by then, soonest first. */
const loadDue = cache(async () => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const now = Date.now();
  const today = localDate(new Date(now), viewer.timezone || "UTC");
  const { data } = await supabase.from("revisions").select("topic_id, due_on, topics(name)").is("completed_at", null).lte("due_on", today).order("due_on");
  return data ?? [];
});

/** Those rounds for the counts on the tabs, from the bell's own read. */
export const loadDueRounds = async () => (await loadDue()).map((r) => ({ topicId: r.topic_id, dueOn: r.due_on }));

/**
 * What the bell shows on every screen: slots still to start, revisions due, the running timer, friend requests, and a freeze just used.
 * Read once a request: the counts on the tabs come from it too.
 */
export const loadNoticeData = cache(async (): Promise<NoticeData> => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const now = Date.now();
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(new Date(now), timeZone);
  const [slots, revisions, session, streak, requests, roomInvites] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, title, kind, plan_date, start_time, duration_minutes")
      .gte("plan_date", today)
      .lte("plan_date", addDays(today, 1))
      .eq("status", "planned")
      .not("start_time", "is", null),
    loadDue(),
    loadOpenSession(supabase),
    loadStreak(),
    supabase
      .from("friendships")
      .select("id, requester:profiles!friendships_requester_id_fkey(name:display_name)")
      .eq("addressee_id", viewer.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    readFriendInvites(supabase),
  ]);
  const frozen = streak ? justFrozen(streak.days) : 0;
  // One line per topic, however many of its rounds are due.
  const topics = new Map(revisions.toReversed().map((r) => [r.topic_id, { topic: nameOf(r.topics), dueOn: r.due_on }]));
  return {
    timeZone,
    serverNow: now,
    slots: (slots.data ?? []).flatMap((s) =>
      s.plan_date && s.start_time
        ? [{ id: s.id, title: s.title, date: s.plan_date, startTime: s.start_time, durationMinutes: s.duration_minutes, isBreak: s.kind === "break" }]
        : [],
    ),
    revisions: [...topics.values()].sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
    session,
    freeze: streak && frozen ? { today: streak.today, days: frozen, left: streak.freezes } : null,
    granted: streak && !frozen && justGranted(streak.days) ? { today: streak.today } : null,
    friendRequests: (requests.data ?? []).map((r) => ({ id: r.id, name: nameOf(r.requester, "Someone") })),
    viewerId: viewer.id,
    roomInvites,
  };
});
