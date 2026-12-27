"use server";

import { getViewer } from "@/lib/auth/viewer";
import { addDays, localDate } from "@/lib/study-loop/dates";
import { periodOf } from "@/lib/study-loop/analysis";
import { loadAnalysis } from "@/lib/study-loop/server/analysis";
import { createClient } from "@/lib/supabase/server";
import { cardOfAnalysis, type ShareCard } from "./card";
import type { ReminderFacts } from "./reminders";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };
const LOOK_BACK_DAYS = 60;

/** What decides which reminder fits. Only read once a reminder may come at all, so it costs no page anything. */
export async function loadReminderFacts(): Promise<Result<{ facts: ReminderFacts }>> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  const week = periodOf("week", today).from;
  const { data: sessions, error } = await supabase.from("study_sessions").select("local_date, focus_seconds").gte("local_date", addDays(today, -LOOK_BACK_DAYS)).gt("focus_seconds", 0).order("local_date", { ascending: false });
  if (error) return { ok: false, error: error.message };
  const thisWeek = sessions.filter((s) => s.local_date >= week);
  return {
    ok: true,
    facts: {
      weekMinutes: Math.floor(thisWeek.reduce((n, s) => n + s.focus_seconds, 0) / 60),
      weekDays: new Set(thisWeek.map((s) => s.local_date)).size,
      focusDays: new Set(sessions.map((s) => s.local_date)).size,
    },
  };
}

/** This week, for the picture. */
export async function loadWeekCard(): Promise<Result<{ card: ShareCard }>> {
  try {
    return { ok: true, card: cardOfAnalysis(await loadAnalysis({ view: "week" })) };
  } catch (e) {
    // Being sent to log in is not a failure.
    if (typeof e === "object" && e && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
    return { ok: false, error: "Your week didn\u2019t load. Try again in a moment." };
  }
}
