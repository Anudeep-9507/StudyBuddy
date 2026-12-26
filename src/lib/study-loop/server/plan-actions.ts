"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { addDays, localDate, localMinutes, type ISODate } from "../dates";
import type { LeftSlot } from "../goal-day";
import type { ActionResult } from "./actions";
import { dayBegun, MIN_GOAL_MINUTES, type Streak } from "../streak";
import { DEFAULT_SLOT_MINUTES } from "../timer";
import { makeRoom, nextFreeStart, reorderSlots, sortItems } from "../today";
import { dailyIndex, loadRoutine, makeDailyRoom, saveDaily, type DailyFields } from "./daily-slot";
import { dueRevision } from "./queries";
import { must, selectAll } from "./read";
import { dayText, lengthText, logActivity, timeText, type ActivityEntry } from "./activity";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";

function refreshPlan() {
  revalidatePath("/today");
  refresh();
}

export interface SlotInput {
  kind: "session" | "task" | "break";
  title: string;
  note?: string;
  planDate: string | null;
  /** "HH:MM" in 24 hours. Required for anything planned on a day. */
  startTime?: string | null;
  durationMinutes?: number | null;
  subjectId?: string | null;
  topicId?: string | null;
  /** Done only after its full time, and locked on its day. Left as it was when not given. */
  mandatory?: boolean;
  /** Whether it repeats on every day after. Left as it was when not given. */
  repeatDaily?: boolean;
  /** Local "YYYY-MM-DDTHH:MM" in the student's zone, for to-dos with a deadline. */
  dueLocal?: string | null;
}

/** Turns a local date-time in `timeZone` into a UTC ISO string. */
function zonedToUTC(local: string, timeZone: string): string {
  const asUTC = new Date(`${local}:00Z`);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(asUTC);
  const p: Record<string, string> = {};
  for (const { type, value } of parts) p[type] = value;
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(asUTC.getTime() - (shown - asUTC.getTime())).toISOString();
}

function validate(input: SlotInput): string | null {
  const title = input.title.trim();
  if (!title) return "Give it a title.";
  if (title.length > 200) return "Keep the title under 200 characters.";
  if (input.note && input.note.length > 140) return "Keep the note under 140 characters.";
  if (input.durationMinutes != null && (input.durationMinutes < 1 || input.durationMinutes > 720))
    return "Pick a length between 1 minute and 12 hours.";
  // Focus mode runs for exactly this long.
  if (input.planDate && !input.durationMinutes) return "Set a length, so the timer knows how long to run.";
  if (input.kind !== "task" && !input.planDate) return "Pick a day for this slot.";
  if (input.planDate && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime ?? "")) return "Pick a start time.";
  return null;
}

/** The session running a slot, if it is the one on the timer now. */
async function runningOn(supabase: Awaited<ReturnType<typeof createClient>>, slotId: string) {
  const { data, error } = await supabase.from("study_sessions").select("id").eq("plan_item_id", slotId).is("ended_at", null).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Moves the day's later planned slots on, so a break fits in between them (see makeRoom). Best effort: without it the
 * break overlaps, which the student can see and fix. Returns how many moved.
 */
async function roomForBreak(supabase: Awaited<ReturnType<typeof createClient>>, breakId: string, day: string, start: string, minutes: number, title: string): Promise<number> {
  const [slots, open] = await Promise.all([
    supabase.from("plan_items").select("id, kind, title, start_time, duration_minutes, position").eq("plan_date", day).eq("status", "planned").neq("id", breakId),
    supabase.from("study_sessions").select("plan_item_id").is("ended_at", null).maybeSingle(),
  ]);
  if (slots.error || open.error) return 0;
  const rows = new Map(slots.data.filter((s) => s.id !== open.data?.plan_item_id).map((s) => [s.id, s]));
  const moves = makeRoom([...rows.values()].map((s) => ({ id: s.id, startTime: s.start_time, durationMinutes: s.duration_minutes, position: s.position })), start, minutes);
  if (!moves?.length) return 0;
  // One upsert, so all of them move or none does. Kind and title are only there because inserts need them.
  const { error } = await supabase.from("plan_items").upsert(
    moves.map((m) => {
      const { kind, title, position } = rows.get(m.id)!;
      return { id: m.id, kind, title, position, plan_date: day, start_time: m.startTime };
    }),
    { onConflict: "id" },
  );
  if (error) {
    console.warn("making room for a break failed:", error.message);
    return 0;
  }
  await logActivity(
    supabase,
    moves.map((m) => ({ day, kind: "block_edited" as const, title: rows.get(m.id)!.title, detail: `start ${timeText(rows.get(m.id)!.start_time)} \u2192 ${timeText(m.startTime)}, to make room for ${title}`, planItemId: m.id })),
  );
  return moves.length;
}

/**
 * Adds or edits a slot. A break makes room for itself: `moved` is how many later slots start later now.
 * `repeatFailed`: the slot is saved, but its daily repeat isn't.
 */
export async function savePlanItem(input: SlotInput, id?: string): Promise<ActionResult<{ id: string; repeatFailed: boolean; moved: number }>> {
  const problem = validate(input);
  if (problem) return { ok: false, error: problem };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  let dueAt: string | null = null;
  if (input.dueLocal) dueAt = zonedToUTC(input.dueLocal, viewer.timezone || "UTC");
  let old: SlotRow | null = null;
  if (id) {
    const prev = await supabase.from("plan_items").select(SLOT_COLUMNS).eq("id", id).maybeSingle();
    if (prev.error) return { ok: false, error: SAVE_FAILED };
    old = prev.data;
    if (!old) {
      refreshPlan();
      return { ok: false, error: "This slot was deleted somewhere else, so there\u2019s nothing to save." };
    }
  }
  // A new slot without a time goes after the others that have none.
  let position: number | undefined;
  if (!id && input.planDate) {
    const last = await supabase
      .from("plan_items")
      .select("position")
      .eq("plan_date", input.planDate)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last.error) return { ok: false, error: SAVE_FAILED };
    position = (last.data?.position ?? 0) + 1;
  }
  const row = {
    ...(position === undefined ? {} : { position }),
    kind: input.kind,
    title: input.title.trim(),
    note: input.note?.trim() || null,
    plan_date: input.planDate,
    start_time: input.planDate ? input.startTime || null : null,
    duration_minutes: input.durationMinutes || null,
    subject_id: input.subjectId || null,
    topic_id: input.topicId || null,
    // A break is never something to finish.
    mandatory: input.kind !== "break" && (input.mandatory ?? old?.mandatory ?? false),
    // Left alone unless the form has a deadline field, so editing a slot can't drop one.
    ...(input.dueLocal === undefined ? {} : { due_at: dueAt }),
  };
  const today = localDate(new Date(), viewer.timezone || "UTC");
  // A form left open past midnight still has yesterday's date.
  if (row.plan_date && row.plan_date < today) {
    refreshPlan();
    return { ok: false, error: "That day is over. Pick today or a later day." };
  }
  if (old?.status === "done" && old.plan_date !== row.plan_date) {
    refreshPlan();
    return { ok: false, error: "This slot is done, so it stays on its day." };
  }
  // The timer took the slot's length when it started, so it can't change under it.
  let running: Awaited<ReturnType<typeof runningOn>> = null;
  if (id) {
    try {
      running = await runningOn(supabase, id);
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
  }
  if (running && old && (old.plan_date !== row.plan_date || old.duration_minutes !== row.duration_minutes)) {
    refreshPlan();
    return { ok: false, error: "The timer is running this slot. Finish it before you change its length or day." };
  }
  // A mandatory slot is locked once its day has come, whichever tab or form asks. Until then it can still change.
  const isLocked = !!old?.mandatory && (old.plan_date ?? today) <= today;
  if (isLocked && !row.mandatory) {
    refreshPlan();
    return { ok: false, error: "This slot is locked as mandatory, so that can\u2019t be changed." };
  }
  if (isLocked && old?.plan_date && old.plan_date !== row.plan_date) {
    refreshPlan();
    return { ok: false, error: "This slot is mandatory, so it can\u2019t move to another day." };
  }
  const locked = isLocked ? (old?.duration_minutes ?? DEFAULT_SLOT_MINUTES) : 0;
  if ((row.duration_minutes ?? DEFAULT_SLOT_MINUTES) < locked) {
    refreshPlan();
    return { ok: false, error: `This slot is mandatory, so it can\u2019t be shorter than ${lengthText(locked)}.` };
  }
  // What it repeated as before this save, while the slot still looks the way the routine knows it.
  const wantsRepeat = input.planDate ? input.repeatDaily : undefined;
  let routine: Awaited<ReturnType<typeof loadRoutine>> = null;
  let index = -1;
  if (wantsRepeat !== undefined) {
    try {
      routine = await loadRoutine(supabase);
      if (id && old) index = await dailyIndex(supabase, routine, id, old.plan_date ?? today);
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
  }
  const res = id
    ? await supabase.from("plan_items").update(row).eq("id", id).select("id").single()
    : await supabase.from("plan_items").insert(row).select("id").single();
  if (res.error || !res.data) return { ok: false, error: SAVE_FAILED };
  const slotId = res.data.id;
  // The running timer goes along with a new subject or topic, so its time is logged under the right one.
  if (running && old && (old.subject_id !== row.subject_id || old.topic_id !== row.topic_id)) {
    const revisionId = await dueRevision(supabase, row.topic_id, today);
    await supabase
      .from("study_sessions")
      .update({ subject_id: row.subject_id, topic_id: row.topic_id, revision_id: revisionId })
      .eq("id", running.id)
      .is("ended_at", null);
  }
  await logActivity(
    supabase,
    slotChanges(old, { ...row, plan_date: row.plan_date ?? today }, today).map((l) => ({ ...l, planItemId: slotId })),
  );
  const isBreak = row.kind === "break" && row.plan_date && row.start_time && row.duration_minutes;
  const needsRoom = isBreak && (!old || old.plan_date !== row.plan_date || old.duration_minutes !== row.duration_minutes || old.start_time?.slice(0, 5) !== row.start_time);
  const moved = needsRoom && old?.status !== "done" && old?.status !== "skipped" ? await roomForBreak(supabase, slotId, row.plan_date!, row.start_time!, row.duration_minutes!, row.title) : 0;
  let repeatFailed = false;
  if (wantsRepeat !== undefined && row.plan_date) {
    try {
      const changed = await saveDaily(supabase, {
        routine,
        index,
        before: old && dailyFields(old),
        now: dailyFields(row),
        day: row.plan_date as ISODate,
        today,
        repeat: wantsRepeat,
      });
      if (changed && wantsRepeat && isBreak) await makeDailyRoom(supabase, dailyFields(row), row.plan_date as ISODate, today);
      if (changed && wantsRepeat !== index >= 0) {
        await logActivity(supabase, {
          day: row.plan_date,
          kind: "block_edited",
          title: row.title,
          detail: wantsRepeat ? "Repeats daily" : "No longer repeats daily",
          planItemId: slotId,
        });
      }
    } catch (err) {
      console.warn("daily repeat failed:", err);
      repeatFailed = true;
    }
  }
  refreshPlan();
  return { ok: true, id: slotId, repeatFailed, moved };
}

function dailyFields(s: DailyFields): DailyFields {
  const { kind, title, note, start_time, duration_minutes, subject_id, topic_id, mandatory } = s;
  return { kind, title, note, start_time, duration_minutes, subject_id, topic_id, mandatory };
}

const SLOT_COLUMNS = "kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, mandatory, status";
type SlotRow = {
  kind: string;
  title: string;
  note: string | null;
  plan_date: string | null;
  start_time: string | null;
  duration_minutes: number | null;
  subject_id: string | null;
  topic_id: string | null;
  mandatory: boolean;
  status: string;
};

/** The history lines for adding a slot, or for editing `old` into `now`. */
function slotChanges(old: SlotRow | null, now: Omit<SlotRow, "status"> & { plan_date: string }, today: string): ActivityEntry[] {
  const when = [timeText(now.start_time), lengthText(now.duration_minutes), now.mandatory && "Mandatory"].filter(Boolean).join(" \u00b7 ");
  if (!old) return [{ day: now.plan_date, kind: "block_added", title: now.title, detail: when || null }];
  const lines: ActivityEntry[] = [];
  const oldDay = old.plan_date ?? today;
  if (oldDay !== now.plan_date) {
    lines.push({ day: now.plan_date, kind: "block_moved", title: now.title, detail: `Moved here from ${dayText(oldDay, today)}` });
    lines.push({ day: oldDay, kind: "block_moved", title: now.title, detail: `Moved to ${dayText(now.plan_date, today)}` });
  }
  const changed: string[] = [];
  if (old.mandatory !== now.mandatory) changed.push(now.mandatory ? "now mandatory" : "no longer mandatory");
  if (old.title !== now.title) changed.push(`renamed from \u201c${old.title}\u201d`);
  if (old.kind !== now.kind) changed.push(`now a ${now.kind === "session" ? "study slot" : now.kind}`);
  const from = (v: string | null, none: string) => v ?? none;
  if (timeText(old.start_time) !== timeText(now.start_time))
    changed.push(`start ${from(timeText(old.start_time), "unset")} \u2192 ${from(timeText(now.start_time), "unset")}`);
  if (old.duration_minutes !== now.duration_minutes)
    changed.push(`length ${from(lengthText(old.duration_minutes), "unset")} \u2192 ${from(lengthText(now.duration_minutes), "unset")}`);
  if (old.subject_id !== now.subject_id || old.topic_id !== now.topic_id) changed.push("subject or topic changed");
  if (changed.length) {
    const text = changed.join(", ");
    lines.push({ day: now.plan_date, kind: "block_edited", title: now.title, detail: text[0].toUpperCase() + text.slice(1) });
  }
  return lines;
}

/** Puts a day's slots in a new order. `ids` lists every slot of the day; times follow the order (see reorderSlots). */
export async function reorderPlanItems(day: string, ids: string[]): Promise<ActionResult<object>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_items")
    .select("id, kind, title, start_time, duration_minutes, position")
    .eq("plan_date", day);
  if (error) return { ok: false, error: SAVE_FAILED };
  const rows = new Map(data.map((r) => [r.id, r]));
  if (rows.size !== ids.length || new Set(ids).size !== ids.length || ids.some((id) => !rows.has(id))) {
    refreshPlan();
    return { ok: false, error: "Your plan changed somewhere else. Try moving it again." };
  }
  const before = data
    .map((r) => ({ id: r.id, startTime: r.start_time, durationMinutes: r.duration_minutes, position: r.position }))
    .sort(sortItems);
  // One upsert, so the whole order saves or none of it does. Kind and title are only there because inserts need them.
  const saved = await supabase.from("plan_items").upsert(
    reorderSlots(before, ids).map((b) => {
      const { kind, title } = rows.get(b.id)!;
      return { id: b.id, kind, title, plan_date: day, start_time: b.startTime, position: b.position };
    }),
    { onConflict: "id" },
  );
  if (saved.error) return { ok: false, error: SAVE_FAILED };
  const order = before.map((b) => b.id);
  // The slot that was dragged: taking it out leaves the rest in the same order as before.
  const movedId = ids.find((id, i) => id !== order[i] && ids.filter((x) => x !== id).every((x, j) => x === order.filter((y) => y !== id)[j]));
  const movedRow = movedId ? rows.get(movedId) : undefined;
  if (movedId && movedRow) {
    const at = ids.indexOf(movedId);
    const start = timeText(reorderSlots(before, ids).find((b) => b.id === movedId)?.startTime);
    await logActivity(supabase, {
      day,
      kind: "block_reordered",
      title: movedRow.title,
      planItemId: movedId,
      detail: `Moved to ${at + 1} of ${ids.length}${start ? `, now starts ${start}` : ""}`,
    });
  } else {
    await logActivity(supabase, { day, kind: "block_reordered", title: "Slots reordered", detail: `${ids.length} slots in a new order` });
  }
  refreshPlan();
  return { ok: true };
}

/** Deletes a slot. Not while the timer runs it, and a mandatory one only before its day comes, whichever tab or form asks. */
export async function deletePlanItem(id: string): Promise<ActionResult<object>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
  try {
    if (await runningOn(supabase, id)) {
      refreshPlan();
      return { ok: false, error: "The timer is running this slot. Finish it first, then delete it." };
    }
  } catch {
    return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  }
  const { data, error } = await supabase
    .from("plan_items")
    .delete()
    .eq("id", id)
    .or(`mandatory.eq.false,plan_date.gt.${today}`)
    // Columns in or() have to be returned too, or the delete is refused.
    .select("title, plan_date, start_time, duration_minutes, mandatory");
  if (error) return { ok: false, error: "That didn\u2019t delete. Check your connection and try again." };
  const gone = data?.[0];
  if (gone) {
    const when = [timeText(gone.start_time), lengthText(gone.duration_minutes)].filter(Boolean).join(" \u00b7 ");
    await logActivity(supabase, {
      day: gone.plan_date ?? today,
      kind: "block_deleted",
      title: gone.title,
      planItemId: id,
      detail: when || null,
    });
  } else {
    const kept = await supabase.from("plan_items").select("id").eq("id", id).maybeSingle();
    if (kept.data) {
      refreshPlan();
      return { ok: false, error: "This slot is mandatory today, so it can\u2019t be deleted." };
    }
  }
  refreshPlan();
  return { ok: true };
}

/**
 * Changes the daily goal, from Settings. It can't be changed on Today.
 *
 * The new goal counts at once, today included, however much of today is done. With the daily goal as today's streak mode
 * that holds until today is started; after that it starts tomorrow and today is pinned to the old one, so that nobody
 * lowers a goal to save a streak
 * (both Anudeep, 26 Dec 2026). The streak itself holds to that in the database.
 *
 * Days without a goal of their own are judged by the profile's goal, so earlier ones are first pinned to the old one:
 * changing the goal must not rewrite whether they met it. A streak that follows the goal keeps its days in the database
 * (study_days.target_seconds).
 */
export async function setDailyGoal(minutes: number): Promise<ActionResult<{ tomorrow: boolean }>> {
  const goal = Math.round(minutes);
  if (!Number.isFinite(goal) || goal < MIN_GOAL_MINUTES || goal > 1440) return { ok: false, error: `Pick a goal between ${MIN_GOAL_MINUTES} minutes and 24 hours.` };
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  let past: { day: string | null; goal_minutes: number | null }[];
  let tomorrow: boolean;
  try {
    const [days, streak] = await Promise.all([
      selectAll((from, to) => supabase.from("daily_progress").select("day, goal_minutes").lt("day", today).order("day").range(from, to)),
      supabase.rpc("my_streak"),
    ]);
    past = days;
    const now = must(streak) as unknown as Streak | null;
    tomorrow = now?.mode === "goal" && dayBegun(now);
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
  const old = { user_id: viewer.id, goal_minutes: viewer.dailyGoalMinutes };
  const pins = [
    ...past.flatMap((d) => (d.day && d.goal_minutes != null ? [{ user_id: viewer.id, day: d.day, goal_minutes: Number(d.goal_minutes) }] : [])),
    // Yesterday is looked back on even when nothing was done on it.
    ...[addDays(today, -1), ...(tomorrow ? [today] : [])].filter((day) => !past.some((d) => d.day === day)).map((day) => ({ ...old, day })),
  ];
  const pinned = await supabase.from("daily_targets").upsert(pins, { onConflict: "user_id,day", ignoreDuplicates: true });
  if (pinned.error) return { ok: false, error: SAVE_FAILED };

  const profile = await supabase.from("profiles").update({ daily_goal_minutes: goal }).eq("id", viewer.id).select("id").single();
  if (profile.error) return { ok: false, error: SAVE_FAILED };
  if (!tomorrow) {
    // A goal of its own would go before the new one. Without it, today follows the profile.
    const freed = await supabase.from("daily_targets").delete().eq("user_id", viewer.id).eq("day", today);
    if (freed.error) return { ok: false, error: SAVE_FAILED };
  }
  await logActivity(supabase, {
    day: today,
    kind: "goal_changed",
    title: `Daily goal set to ${lengthText(goal)}`,
    detail: tomorrow ? "From tomorrow" : "From today",
  });
  refreshPlan();
  revalidatePath("/settings");
  return { ok: true, tomorrow };
}

/** The most slots brought over at once. */
const MAX_BROUGHT = 20;

/**
 * Plans slots that were left undone on an earlier day again for today, each at the next free time from now on. The old
 * ones stay where they were, as what that day came to. They come over as optional slots: being mandatory was a promise
 * for that day.
 */
export async function bringToToday(ids: string[]): Promise<ActionResult<{ added: LeftSlot[]; noRoom: number }>> {
  if (!Array.isArray(ids) || !ids.length || ids.length > MAX_BROUGHT) return { ok: false, error: SAVE_FAILED };
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const now = new Date();
  const timeZone = viewer.timezone || "UTC";
  const today = localDate(now, timeZone);
  const columns = "id, kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, position, status";
  const [old, there] = await Promise.all([
    supabase.from("plan_items").select(columns).in("id", ids).lt("plan_date", today).eq("status", "planned").neq("kind", "break"),
    supabase.from("plan_items").select(columns).eq("plan_date", today),
  ]);
  if (old.error || there.error) return { ok: false, error: SAVE_FAILED };
  type Row = (typeof old.data)[number];
  const work = (s: Row) => JSON.stringify([s.title, s.subject_id, s.topic_id]);
  // Brought over in another tab already.
  const again = new Set(there.data.map(work));
  const wanted = old.data
    .filter((s) => !again.has(work(s)))
    .sort((a, b) => sortItems({ startTime: a.start_time, position: a.position }, { startTime: b.start_time, position: b.position }));

  const busy = there.data.filter((s) => s.status === "planned").map((s) => ({ startTime: s.start_time, durationMinutes: s.duration_minutes }));
  const last = Math.max(0, ...there.data.map((s) => s.position));
  const rows = [];
  for (const { kind, title, note, duration_minutes, subject_id, topic_id } of wanted) {
    const minutes = duration_minutes ?? DEFAULT_SLOT_MINUTES;
    const start = nextFreeStart(busy, minutes, localMinutes(now, timeZone));
    if (!start) continue;
    busy.push({ startTime: start, durationMinutes: minutes });
    rows.push({ kind, title, note, plan_date: today, start_time: start, duration_minutes: minutes, subject_id, topic_id, mandatory: false, position: last + rows.length + 1 });
  }
  let added: LeftSlot[] = [];
  if (rows.length) {
    const res = await supabase.from("plan_items").insert(rows).select("id, title, start_time, duration_minutes");
    if (res.error) return { ok: false, error: SAVE_FAILED };
    added = res.data.map((s) => ({ id: s.id, title: s.title, startTime: s.start_time, minutes: s.duration_minutes }));
    await logActivity(
      supabase,
      added.map((s) => ({ day: today, kind: "block_added" as const, title: s.title, detail: [timeText(s.startTime), lengthText(s.minutes), "left from an earlier day"].filter(Boolean).join(" \u00b7 "), planItemId: s.id })),
    );
  }
  refreshPlan();
  return { ok: true, added, noRoom: wanted.length - rows.length };
}
