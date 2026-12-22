"use server";

import { refresh, revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { localDate, type ISODate } from "../dates";
import type { ActionResult } from "./actions";
import { DEFAULT_SLOT_MINUTES } from "../timer";
import { reorderSlots, sortItems } from "../today";
import { dailyIndex, loadRoutine, saveDaily, type DailyFields } from "./daily-slot";
import { selectAll } from "./read";
import { dayText, lengthText, logActivity, timeText, type ActivityEntry } from "./activity";

const SAVE_FAILED = "That didn\u2019t save. Check your connection and try again.";
/** Postgres: the row is already there. */
const UNIQUE_VIOLATION = "23505";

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
  /** The day counts towards the streak only if this slot is done. Left as it was when not given. */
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

/** Adds or edits a slot. `repeatFailed`: the slot is saved, but its daily repeat isn't. */
export async function savePlanItem(input: SlotInput, id?: string): Promise<ActionResult<{ id: string; repeatFailed: boolean }>> {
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
  await logActivity(
    supabase,
    slotChanges(old, { ...row, plan_date: row.plan_date ?? today }, today).map((l) => ({ ...l, planItemId: slotId })),
  );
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
  return { ok: true, id: slotId, repeatFailed };
}

function dailyFields(s: DailyFields): DailyFields {
  const { kind, title, note, start_time, duration_minutes, subject_id, topic_id, mandatory } = s;
  return { kind, title, note, start_time, duration_minutes, subject_id, topic_id, mandatory };
}

const SLOT_COLUMNS = "kind, title, note, plan_date, start_time, duration_minutes, subject_id, topic_id, mandatory";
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
};

/** The history lines for adding a slot, or for editing `old` into `now`. */
function slotChanges(old: SlotRow | null, now: SlotRow & { plan_date: string }, today: string): ActivityEntry[] {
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

/** Deletes a slot. A mandatory one can go only before its day comes, whichever tab or form asks. */
export async function deletePlanItem(id: string): Promise<ActionResult<object>> {
  const [supabase, viewer] = await Promise.all([createClient(), getViewer()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");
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
 * Sets today's goal. It can be set once a day: the row in daily_targets is the lock, and its primary key turns down
 * a second try, even from another tab. With "usual" the goal also becomes the usual one for the days after.
 *
 * Past days without a goal of their own are judged by the profile's goal, so they are first pinned to the old one:
 * changing the usual goal must not rewrite the streak.
 */
export async function setTodayGoal(minutes: number, scope: "today" | "usual"): Promise<ActionResult<object>> {
  const goal = Math.round(minutes);
  if (!Number.isFinite(goal) || goal < 1 || goal > 1440) return { ok: false, error: "Pick a goal between 1 minute and 24 hours." };
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const today = localDate(new Date(), viewer.timezone || "UTC");

  if (scope === "usual") {
    let past: { day: string | null; goal_minutes: number | null }[];
    try {
      past = await selectAll((from, to) =>
        supabase.from("daily_progress").select("day, goal_minutes").lt("day", today).order("day").range(from, to),
      );
    } catch {
      return { ok: false, error: SAVE_FAILED };
    }
    const pins = past.flatMap((d) =>
      d.day && d.goal_minutes != null ? [{ user_id: viewer.id, day: d.day, goal_minutes: Number(d.goal_minutes) }] : [],
    );
    if (pins.length) {
      const { error } = await supabase.from("daily_targets").upsert(pins, { onConflict: "user_id,day", ignoreDuplicates: true });
      if (error) return { ok: false, error: SAVE_FAILED };
    }
  }

  const own = await supabase.from("daily_targets").insert({ user_id: viewer.id, day: today, goal_minutes: goal });
  if (own.error) {
    if (own.error.code !== UNIQUE_VIOLATION) return { ok: false, error: SAVE_FAILED };
    refreshPlan();
    return { ok: false, error: "Today\u2019s goal is already set. You can set a new one tomorrow." };
  }

  if (scope === "usual") {
    const profile = await supabase.from("profiles").update({ daily_goal_minutes: goal }).eq("id", viewer.id).select("id").single();
    if (profile.error) {
      // Nothing was saved as far as the student can tell, so today must not stay locked.
      await supabase.from("daily_targets").delete().eq("day", today);
      return { ok: false, error: SAVE_FAILED };
    }
  }
  await logActivity(supabase, {
    day: today,
    kind: "goal_changed",
    title: `Today\u2019s goal set to ${lengthText(goal)}`,
    detail: scope === "usual" ? "And every day after" : null,
  });
  refreshPlan();
  return { ok: true };
}
