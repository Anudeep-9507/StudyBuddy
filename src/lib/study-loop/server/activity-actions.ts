"use server";

import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate } from "../dates";
import { buildDayStory, buildSlotStory, type StoryChange, type StorySession, type StoryEntry, type StorySlot } from "../day-story";
import { parseSegments, toTechnique } from "../session";
import { isBreakSlot } from "../timer";
import type { ActionResult } from "./actions";
import type { ActivityKind } from "./activity";

const MISSING_TABLE = ["42P01", "42703", "PGRST205", "PGRST204"];
const LOAD_FAILED = "The history didn\u2019t load. Check your connection and try again.";

const SLOT = "id, plan_date, kind, title, start_time, completed_at";
const SESSION = "id, plan_item_id, local_date, technique, segments, started_at, ended_at, focus_seconds, subjects(name), topics(name)";
const CHANGE = "day, plan_item_id, kind, title, detail, created_at";
/** The kinds of change the history tells. Renames and the like share a kind with moves, and are left out there. */
const PLAN_CHANGES: ActivityKind[] = ["block_added", "block_edited", "block_moved", "block_reordered", "block_deleted", "block_skipped"];
/** Where a run of the timer was cut. When it began and ended is on the session. */
const TIMER_CHANGES: ActivityKind[] = ["timer_started", "timer_break", "timer_resumed", "timer_restarted"];

type Named = { name: string } | { name: string }[] | null;
const nameOf = (x: Named) => (Array.isArray(x) ? x[0] : x)?.name ?? null;

const toSlot = (r: { id: string; title: string; start_time: string | null; completed_at: string | null }): StorySlot => ({
  id: r.id,
  title: r.title,
  startTime: r.start_time,
  completedAt: r.completed_at,
});
const toSession = (r: { id: string; plan_item_id: string | null; local_date: string; technique: string; segments: unknown; started_at: string; ended_at: string | null; focus_seconds: number; subjects: Named; topics: Named }): StorySession => ({
  id: r.id,
  slotId: r.plan_item_id,
  about: nameOf(r.topics) ?? nameOf(r.subjects),
  isBreak: isBreakSlot({ technique: toTechnique(r.technique), segments: parseSegments(r.segments) }),
  day: r.local_date,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  focusSeconds: r.focus_seconds,
});
const toChange = (r: { plan_item_id: string | null; kind: string; title: string; detail: string | null; created_at: string }): StoryChange => ({
  slotId: r.plan_item_id,
  kind: r.kind,
  title: r.title,
  detail: r.detail,
  at: r.created_at,
});

/** A day's focus, breaks and changes to the plan, first to last. */
export async function loadDayHistory(day: string): Promise<ActionResult<{ entries: StoryEntry[] }>> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: "That day isn\u2019t valid." };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const [slots, sessions, changes] = await Promise.all([
    supabase.from("plan_items").select(SLOT).eq("plan_date", day),
    supabase.from("study_sessions").select(SESSION).eq("local_date", day).order("started_at"),
    // A run that goes on past midnight logs its breaks on the day after.
    supabase.from("activity_log").select(CHANGE).in("day", [day, addDays(day, 1)]).in("kind", [...PLAN_CHANGES, ...TIMER_CHANGES]).order("created_at"),
  ]);
  // Before the change log exists, the slots and focus time still tell most of it.
  if (slots.error || sessions.error || (changes.error && !MISSING_TABLE.includes(changes.error.code))) return { ok: false, error: LOAD_FAILED };
  const timeZone = viewer.timezone || "UTC";
  return {
    ok: true,
    entries: buildDayStory({
      day,
      today: localDate(new Date(), timeZone),
      timeZone,
      slots: slots.data.map(toSlot),
      sessions: sessions.data.map(toSession),
      changes: (changes.data ?? []).filter((c) => c.day === day || c.kind.startsWith("timer_")).map(toChange),
    }),
  };
}

/** What to know about one slot before changing it, in a line or two. Empty when there is nothing. */
export async function loadSlotHistory(planItemId: string): Promise<ActionResult<{ lines: string[] }>> {
  if (!/^[0-9a-f-]{36}$/i.test(planItemId)) return { ok: false, error: "That slot isn\u2019t valid." };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const [slot, sessions, changes] = await Promise.all([
    supabase.from("plan_items").select(SLOT).eq("id", planItemId).maybeSingle(),
    supabase.from("study_sessions").select(SESSION).eq("plan_item_id", planItemId),
    supabase.from("activity_log").select(CHANGE).eq("plan_item_id", planItemId).in("kind", PLAN_CHANGES).order("created_at"),
  ]);
  if (slot.error || sessions.error || (changes.error && !MISSING_TABLE.includes(changes.error.code))) return { ok: false, error: LOAD_FAILED };
  if (!slot.data?.plan_date || slot.data.kind === "break") return { ok: true, lines: [] };
  const timeZone = viewer.timezone || "UTC";
  return {
    ok: true,
    lines: buildSlotStory({
      day: slot.data.plan_date,
      today: localDate(new Date(), timeZone),
      timeZone,
      slot: toSlot(slot.data),
      sessions: sessions.data.map(toSession),
      changes: (changes.data ?? []).map(toChange),
    }),
  };
}
