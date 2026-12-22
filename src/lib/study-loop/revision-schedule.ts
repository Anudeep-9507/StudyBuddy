/**
 * Revision schedules a student picks per subject, the first time they add one of its topics to revision.
 * Days count from the day a topic is added ("Day 1" is the next day). set_revision_schedule in
 * supabase/migrations/20261221084635_revision_schedules.sql checks the same rules.
 */
export type SchedulePresetId = "balanced" | "intensive";

export interface SchedulePreset {
  id: SchedulePresetId;
  name: string;
  blurb: string;
  days: readonly number[];
  recommended?: boolean;
}

export const SCHEDULE_PRESETS: readonly SchedulePreset[] = [
  {
    id: "balanced",
    name: "Balanced",
    blurb: "For consistent learning and long-term retention.",
    days: [1, 3, 7, 14, 30],
    recommended: true,
  },
  {
    id: "intensive",
    name: "Intensive",
    blurb: "For difficult topics, important concepts and exam preparation.",
    days: [1, 2, 4, 7, 14],
  },
];

export const MAX_INTERVALS = 10;
export const MAX_DAY = 365;

/** Why a schedule can't be saved, in words for the student, or null when it can. */
export function scheduleError(days: readonly (number | null)[]): string | null {
  if (days.length === 0) return "Add at least one revision day.";
  if (days.length > MAX_INTERVALS) return `Keep it to ${MAX_INTERVALS} revision days or fewer.`;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d == null || !Number.isInteger(d) || d < 1 || d > MAX_DAY) return `Revision days go from Day 1 to Day ${MAX_DAY}.`;
    const prev = days[i - 1];
    if (i > 0 && prev != null && d <= prev) return "Each revision day must come after the one before it.";
  }
  return null;
}

/** The day a new custom interval suggests: a week after the last one, capped at the limit. */
export function nextIntervalDay(days: readonly (number | null)[]): number {
  const last = [...days].reverse().find((d): d is number => d != null && Number.isFinite(d)) ?? 0;
  return Math.min(MAX_DAY, last === 0 ? 1 : last + 7);
}

/** The preset a saved schedule matches, if any. */
export function presetFor(days: readonly number[] | null): SchedulePresetId | null {
  if (!days) return null;
  return SCHEDULE_PRESETS.find((p) => p.days.length === days.length && p.days.every((d, i) => d === days[i]))?.id ?? null;
}
