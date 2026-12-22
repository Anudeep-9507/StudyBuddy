import "server-only";
import { cache } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { streakLength } from "../today";

export interface ShellStats {
  /** Consecutive days the daily goal and mandatory slots were done (see streakLength). */
  streak: number;
}

/** What the top bar shows on every screen besides the bell (see notices.ts): the streak pill. */
export const loadShellStats = cache(async (): Promise<ShellStats> => {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const progress = await supabase
    .from("daily_progress")
    .select("day, focus_minutes, goal_minutes, mandatory_left")
    .gte("day", addDays(today, -400));
  const days = (progress.data ?? []).map((d) => ({
    day: d.day as string,
    focusMinutes: Number(d.focus_minutes) || 0,
    goalMinutes: Number(d.goal_minutes) || 0,
    mandatoryLeft: Number(d.mandatory_left) || 0,
  }));
  return { streak: streakLength(days, today) };
});
