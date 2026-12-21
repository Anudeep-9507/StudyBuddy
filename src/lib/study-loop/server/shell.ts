import "server-only";
import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { streakLength } from "../today";

export interface ShellStats {
  /** Consecutive days the daily goal and mandatory blocks were done (see streakLength). */
  streak: number;
  /** Topics with a revision due today or overdue: the dot on the reminders bell. */
  revisionsDue: number;
}

/** The two numbers the top bar shows on every screen: the streak pill and the reminders dot. */
export const loadShellStats = cache(async (): Promise<ShellStats> => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const [progress, due] = await Promise.all([
    supabase.from("daily_progress").select("day, focus_minutes, goal_minutes, mandatory_left").gte("day", addDays(today, -400)),
    supabase.from("revisions").select("topic_id").is("completed_at", null).lte("due_on", today),
  ]);
  const days = (progress.data ?? []).map((d) => ({
    day: d.day as string,
    focusMinutes: Number(d.focus_minutes) || 0,
    goalMinutes: Number(d.goal_minutes) || 0,
    mandatoryLeft: Number(d.mandatory_left) || 0,
  }));
  return { streak: streakLength(days, today), revisionsDue: new Set((due.data ?? []).map((r) => r.topic_id)).size };
});
