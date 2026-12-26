import { clockTime } from "./dates";

/**
 * Focus mode's clock. Time left is always worked out from timestamps (start, total paused time, current pause),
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
  /** Length of the break the student is taking (the pause), or null when no break is on. */
  breakMinutes?: number | null;
}

/** A break the student started from the timer. "+5 min" adds as much again. */
export const BREAK_MINUTES = 5;
/** The bigger step for stretching a break. */
export const LONG_BREAK_MINUTES = 10;
/** The longest break the student can set by hand. */
export const MAX_BREAK_MINUTES = 120;

export function isBreakLength(minutes: unknown): minutes is number {
  return Number.isInteger(minutes) && (minutes as number) >= 1 && (minutes as number) <= MAX_BREAK_MINUTES;
}

/** What the timer's buttons do. The same change is applied in the browser at once and then on the server. */
export type TimerChange = "break" | "resume" | "extend" | "extend-long" | "restart" | { breakMinutes: number };

export interface BreakView {
  /** Seconds left, 0 once it is over. */
  remaining: number;
  /** 0 to 1. */
  progress: number;
  /** Time is up, and the timer waits for Resume so rest is never logged as focus. */
  over: boolean;
}

/** A planned segment and how far the clock is through it. */
export interface TimerSegment extends PlannedSegment {
  state: "done" | "current" | "upcoming";
  /** 0 to 1, for the current segment. */
  progress?: number;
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
  segments: TimerSegment[];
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

/** What a slot saved without a length runs for. New slots always have one. */
export const DEFAULT_SLOT_MINUTES = 50;

/** The timer a plan slot runs: exactly its own length. */
export function slotTimer(slot: { kind: string; durationMinutes?: number | null }): PlannedSegment[] {
  const minutes = slot.durationMinutes || (slot.kind === "break" ? BREAK_MINUTES : DEFAULT_SLOT_MINUTES);
  return slot.kind === "break" ? [{ kind: "break", minutes }] : customPlan(minutes);
}

/** A break slot: there is no focus in the plan, before or after the break. */
export function isBreakSlot(timer: Pick<TimerSession, "technique" | "segments">): boolean {
  return timer.technique !== "stopwatch" && timer.segments.length > 0 && !timer.segments.some((s) => s.kind === "focus");
}

export function techniqueLabel(technique: Technique, segments: readonly PlannedSegment[]): string {
  if (technique === "stopwatch") return "Stopwatch";
  const focus = segments.find((s) => s.kind === "focus");
  const rest = segments.find((s) => s.kind === "break");
  // A break cut short or stretched keeps an uneven length.
  if (technique === "pomodoro" && focus && rest) return `Pomodoro ${focus.minutes} / ${Math.max(1, Math.round(rest.minutes))}`;
  const total = segments.filter((s) => s.kind === "focus").reduce((n, s) => n + s.minutes, 0);
  return total || !rest ? `Focus ${total} min` : `Break ${Math.max(1, Math.round(rest.minutes))} min`;
}

export function plannedFocusSeconds(segments: readonly PlannedSegment[]): number {
  return segments.filter((s) => s.kind === "focus").reduce((n, s) => n + s.minutes * 60, 0);
}

/** Allowed gap between the browser's clock and the server's when a timer finishes on its own. */
const FULL_TIME_SLACK_SECONDS = 5;

/** The whole planned focus time was studied. A mandatory slot is done only then. */
export function ranFullTime(segments: readonly PlannedSegment[], focusSeconds: number): boolean {
  return focusSeconds + FULL_TIME_SLACK_SECONDS >= plannedFocusSeconds(segments);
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
  return s.pausedAt == null
    ? s
    : { ...s, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), pausedAt: null, breakMinutes: null };
}

/** The break in progress, or null while the plan is running. */
export function breakView(s: TimerSession, now: number): BreakView | null {
  if (s.pausedAt == null) return null;
  const total = (s.breakMinutes ?? BREAK_MINUTES) * 60;
  const gone = Math.max(0, Math.floor((now - s.pausedAt) / 1000));
  return { remaining: Math.max(0, total - gone), progress: Math.min(1, gone / total), over: gone >= total };
}

/** True during a planned break that has more focus after it, so "Resume" has something to go back to. */
export function canSkipBreak(s: TimerSession, view: TimerView): boolean {
  return view.mode === "break" && s.segments.slice(view.segmentIndex + 1).some((x) => x.kind === "focus");
}

/**
 * Applies a button to the timer.
 * - break: stops the focus clock and starts a break beside it.
 * - resume: back to focus, right where it stopped. A planned break ends early.
 * - extend, extend-long: 5 or 10 more minutes of break, counted from now if it is already over.
 * - restart: the clock on show starts over, focus or break.
 * - { breakMinutes }: the break counts down from this many minutes, starting now. Finished focus slots stay logged.
 */
export function changeTimer(s: TimerSession, change: TimerChange, now: number): TimerSession {
  const view = computeTimer(s, now);
  const paused = s.pausedAt != null;
  if (view.finished) return s;
  const withMinutes = (minutes: number): TimerSession => ({
    ...s,
    segments: s.segments.map((x, i) => (i === view.segmentIndex ? { ...x, minutes } : x)),
  });
  if (typeof change === "object") {
    const { breakMinutes } = change;
    if (!isBreakLength(breakMinutes) || (!paused && view.mode !== "break")) return s;
    const fresh = changeTimer(s, "restart", now);
    return paused
      ? { ...fresh, breakMinutes }
      : { ...fresh, segments: s.segments.map((x, i) => (i === view.segmentIndex ? { ...x, minutes: breakMinutes } : x)) };
  }
  switch (change) {
    case "break":
      return paused || view.mode === "break" ? s : { ...pauseTimer(s, now), breakMinutes: BREAK_MINUTES };
    case "resume": {
      if (paused) return resumeTimer(s, now);
      if (!canSkipBreak(s, view)) return s;
      const taken = s.segments[view.segmentIndex].minutes - view.remaining / 60;
      return taken > 0 ? withMinutes(taken) : { ...s, segments: s.segments.filter((_, i) => i !== view.segmentIndex) };
    }
    case "extend":
    case "extend-long": {
      const more = change === "extend" ? BREAK_MINUTES : LONG_BREAK_MINUTES;
      if (!paused) return view.mode === "break" ? withMinutes(s.segments[view.segmentIndex].minutes + more) : s;
      const gone = Math.max(0, now - (s.pausedAt ?? now)) / 60_000;
      return { ...s, breakMinutes: Math.max(s.breakMinutes ?? BREAK_MINUTES, gone) + more };
    }
    case "restart": {
      if (s.pausedAt != null) return { ...s, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), pausedAt: now };
      const before = s.segments.slice(0, Math.max(0, view.segmentIndex)).reduce((n, x) => n + x.minutes * 60_000, 0);
      return { ...s, pausedMs: s.pausedMs + Math.max(0, elapsedMs(s, now) - before) };
    }
  }
}

/** Focus seconds a restart would drop: the part of the current focus slot studied so far. */
export function restartLoss(s: TimerSession, view: TimerView): number {
  if (view.status === "paused" || view.mode === "break") return 0;
  return view.segmentIndex < 0 ? view.focusSeconds : s.segments[view.segmentIndex].minutes * 60 - view.remaining;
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
  const segments: TimerSegment[] = s.segments.map((seg, i) => {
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
 * "5 min break at 6:59 PM" while focusing before a break; empty otherwise. `endsAt` is the epoch ms the current
 * segment ends.
 */
export function breakNote(s: TimerSession, view: TimerView, now: number, timeZone: string): string {
  if (view.finished || view.mode !== "focus" || view.segmentIndex < 0) return "";
  const next = s.segments[view.segmentIndex + 1];
  if (!next || next.kind !== "break") return "";
  return `${next.minutes} min break at ${clockTime(new Date(now + view.remaining * 1000), timeZone)}`;
}

/** Ending before the plan runs out needs a confirmation Dialog; a stopwatch never does. */
export function isEarlyFinish(s: TimerSession, view: TimerView): boolean {
  return s.technique !== "stopwatch" && !view.finished;
}
