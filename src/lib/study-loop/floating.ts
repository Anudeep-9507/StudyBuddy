import { formatClock, formatMinutes } from "@/lib/format";
import type { SharedFocus } from "./focus-store";
import { breakView, canSkipBreak, computeTimer, isBreakSlot, isEarlyFinish, plannedFocusSeconds, ranFullTime } from "./timer";

/** What the floating timer shows, worked out from the shared session. Kept apart from the drawing so it can be tested. */
export type FloatPhase = "focus" | "break" | "over" | "done";

export interface FloatView {
  phase: FloatPhase;
  label: string;
  /** Seconds on the clock: what is left, or what has passed on a stopwatch. */
  seconds: number;
  /** 0 to 1. Focus fills up and a break drains, like the ring on Today. Null for a stopwatch. */
  share: number | null;
  /** Which buttons fit. `resume`: there is focus to go back to. */
  resume: boolean;
  /** Finishing now cuts it short, so it asks first. */
  early: boolean;
  focusSeconds: number;
  /** The slot is a break of its own. */
  breakSlot: boolean;
}

export function floatView(focus: SharedFocus, now: number): FloatView {
  const { timer } = focus;
  const view = computeTimer(timer, now);
  const rest = breakView(timer, now);
  const base = { focusSeconds: view.focusSeconds, breakSlot: isBreakSlot(timer), early: isEarlyFinish(timer, view) };
  if (rest)
    return rest.over
      ? { ...base, phase: "over", label: "Break\u2019s over", seconds: 0, share: 0, resume: true }
      : { ...base, phase: "break", label: "Break time", seconds: rest.remaining, share: 1 - rest.progress, resume: true };
  if (view.finished) return { ...base, phase: "done", label: base.breakSlot ? "Break\u2019s over" : "Time\u2019s up", seconds: 0, share: base.breakSlot ? 0 : 1, resume: false };
  const segment = view.segmentIndex < 0 ? null : timer.segments[view.segmentIndex];
  const left = segment ? view.remaining / (segment.minutes * 60) : 0;
  return view.mode === "break"
    ? { ...base, phase: "break", label: "Break time", seconds: view.remaining, share: left, resume: canSkipBreak(timer, view) }
    : { ...base, phase: "focus", label: "Focus mode", seconds: view.remaining, share: segment ? 1 - left : null, resume: false };
}

/** Whole minutes a session that ends now gets logged. A full run counts in full, even a second or two short. */
export function loggedMinutes(focus: SharedFocus, now: number): number {
  const { segments, technique } = focus.timer;
  const seconds = computeTimer(focus.timer, now).focusSeconds;
  const full = technique !== "stopwatch" && ranFullTime(segments, seconds);
  return Math.floor((full ? Math.max(seconds, plannedFocusSeconds(segments)) : seconds) / 60);
}

/** The question before a session is cut short: the same facts as on Today, in fewer words. */
export function endWarning(focus: SharedFocus, view: FloatView): string {
  const minutes = Math.floor(view.focusSeconds / 60);
  if (focus.mandatory) return `${minutes ? `${formatMinutes(minutes)} will be logged. ` : ""}It\u2019s mandatory, so it won\u2019t count as done.`;
  return minutes ? `${formatMinutes(minutes)} will be logged.` : "Under a minute. The slot stays on your schedule.";
}

/** The tab's name while the timer runs, so the time shows on the tab too. */
export function tabTitle(focus: SharedFocus, now: number): string {
  const view = floatView(focus, now);
  if (view.phase === "over" || view.phase === "done") return `${view.label} \u00b7 StudyBuddy`;
  return `${formatClock(view.seconds)} \u00b7 ${view.phase === "break" ? "Break" : (focus.topic ?? "Focus")}`;
}
