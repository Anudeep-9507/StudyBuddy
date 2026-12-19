import type { FocusSegment } from "@/components/ui/FocusTimer";

/**
 * The focus timer's clock. Time left is always worked out from timestamps (start, total paused time, current pause),
 * never from counting ticks, so a reload, a sleeping laptop or a throttled background tab shows the right time.
 * The same shape is stored on the study_sessions row (segments, started_at, paused_ms, paused_at).
 */
export type Technique = "pomodoro" | "custom" | "stopwatch";

export interface PlannedSegment {
  kind: "focus" | "break";
  minutes: number;
}

export interface TimerSession {
  technique: Technique;
  segments: PlannedSegment[];
  /** Epoch ms. */
  startedAt: number;
  /** Total ms of finished pauses. */
  pausedMs: number;
  /** Epoch ms when the current pause began, or null while running. */
  pausedAt: number | null;
}

export interface TimerView {
  status: "running" | "paused";
  mode: "focus" | "break";
  /** Seconds left in the current segment, or seconds elapsed for a stopwatch. */
  remaining: number;
  /** Seconds studied so far (focus segments only). */
  focusSeconds: number;
  /** Index of the current segment, or -1 for a stopwatch. */
  segmentIndex: number;
  segments: FocusSegment[];
  trackLabel: string;
  /** True once every planned segment has run out. */
  finished: boolean;
}

export const POMODORO = { focus: 25, rest: 5, cycles: 2 } as const;

export function pomodoroPlan(focus = POMODORO.focus, rest = POMODORO.rest, cycles = POMODORO.cycles): PlannedSegment[] {
  return Array.from({ length: cycles }, () => [
    { kind: "focus" as const, minutes: focus },
    { kind: "break" as const, minutes: rest },
  ]).flat();
}

export function customPlan(minutes: number): PlannedSegment[] {
  return [{ kind: "focus", minutes: Math.max(1, Math.round(minutes)) }];
}

export function techniqueLabel(technique: Technique, segments: readonly PlannedSegment[]): string {
  if (technique === "stopwatch") return "Stopwatch";
  const focus = segments.find((s) => s.kind === "focus");
  const rest = segments.find((s) => s.kind === "break");
  if (technique === "pomodoro" && focus && rest) return `Pomodoro ${focus.minutes} / ${rest.minutes}`;
  const total = segments.filter((s) => s.kind === "focus").reduce((n, s) => n + s.minutes, 0);
  return `Focus ${total} min`;
}

export function plannedFocusSeconds(segments: readonly PlannedSegment[]): number {
  return segments.filter((s) => s.kind === "focus").reduce((n, s) => n + s.minutes * 60, 0);
}

/** Milliseconds of timer time that have passed (excluding pauses). */
export function elapsedMs(s: TimerSession, now: number): number {
  const end = s.pausedAt ?? now;
  return Math.max(0, end - s.startedAt - s.pausedMs);
}

export function pauseTimer(s: TimerSession, now: number): TimerSession {
  return s.pausedAt == null ? { ...s, pausedAt: now } : s;
}

export function resumeTimer(s: TimerSession, now: number): TimerSession {
  return s.pausedAt == null ? s : { ...s, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), pausedAt: null };
}

export function computeTimer(s: TimerSession, now: number): TimerView {
  const status = s.pausedAt == null ? "running" : "paused";
  const elapsed = Math.floor(elapsedMs(s, now) / 1000);

  if (s.technique === "stopwatch" || s.segments.length === 0) {
    return {
      status,
      mode: "focus",
      remaining: elapsed,
      focusSeconds: elapsed,
      segmentIndex: -1,
      segments: [],
      trackLabel: "Stopwatch",
      finished: false,
    };
  }

  let left = elapsed;
  let focusSeconds = 0;
  let index = -1;
  let remaining = 0;
  const segments: FocusSegment[] = s.segments.map((seg, i) => {
    const len = seg.minutes * 60;
    if (index === -1 && left < len) {
      index = i;
      remaining = len - left;
      if (seg.kind === "focus") focusSeconds += left;
      const progress = len ? left / len : 0;
      left = 0;
      return { kind: seg.kind, minutes: seg.minutes, state: "current", progress };
    }
    if (index === -1) {
      left -= len;
      if (seg.kind === "focus") focusSeconds += len;
      return { kind: seg.kind, minutes: seg.minutes, state: "done" };
    }
    return { kind: seg.kind, minutes: seg.minutes, state: "upcoming" };
  });

  const finished = index === -1;
  const current = finished ? s.segments[s.segments.length - 1] : s.segments[index];
  const focusCount = s.segments.filter((x) => x.kind === "focus").length;
  const focusOrdinal = finished
    ? focusCount
    : s.segments.slice(0, index + 1).filter((x) => x.kind === "focus").length || 1;
  const pct = finished ? 100 : Math.round(((segments[index].progress ?? 0) * 100));
  const trackLabel =
    s.technique === "pomodoro"
      ? current.kind === "break" && !finished
        ? `Break after pomodoro ${focusOrdinal} of ${focusCount}, ${pct}% done`
        : `Pomodoro ${focusOrdinal} of ${focusCount}, ${pct}% done`
      : `Focus, ${pct}% done`;

  return {
    status,
    mode: finished ? "focus" : current.kind,
    remaining,
    focusSeconds,
    segmentIndex: index,
    segments,
    trackLabel,
    finished,
  };
}

/**
 * "5 min break at 18:59" while focusing before a break; empty otherwise. `endsAt` is the epoch ms the current
 * segment ends.
 */
export function breakNote(s: TimerSession, view: TimerView, now: number, timeZone: string): string {
  if (view.finished || view.mode !== "focus" || view.segmentIndex < 0) return "";
  const next = s.segments[view.segmentIndex + 1];
  if (!next || next.kind !== "break") return "";
  const at = new Date(now + view.remaining * 1000).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  return `${next.minutes} min break at ${at}`;
}

/** Ending before the plan runs out needs a confirmation Dialog; a stopwatch never does. */
export function isEarlyFinish(s: TimerSession, view: TimerView): boolean {
  return s.technique !== "stopwatch" && !view.finished;
}
