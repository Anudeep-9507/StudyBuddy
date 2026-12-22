/**
 * The shared room timer. The database stores when a phase began, never a countdown, so everyone who has the same
 * timestamps sees the same clock, and focus and break follow each other without anything being written.
 * private.room_phase() in the study_rooms migration works out the same thing in SQL; change both together.
 */
export type RoomPhase = "focus" | "break";

export interface RoomTimer {
  /** The phase that began at `startedAt`. */
  phase: RoomPhase;
  round: number;
  /** ISO timestamp. Null: not started. */
  startedAt: string | null;
  pausedAt: string | null;
  /** Goes up with every change, so an older message can't undo a newer one. */
  version: number;
  focusMinutes: number;
  breakMinutes: number;
}

export interface RoomClock {
  state: "idle" | "running" | "paused";
  phase: RoomPhase;
  round: number;
  /** Seconds left in this phase. */
  left: number;
  /** 0 to 100. */
  progress: number;
  /** Changes when the phase or round does, or when someone skips or starts over. */
  key: string;
}

export function roomClock(timer: RoomTimer, now: number): RoomClock {
  const lengths = { focus: timer.focusMinutes * 60_000, break: timer.breakMinutes * 60_000 };
  let { phase, round } = timer;
  if (!timer.startedAt) return { state: "idle", phase, round, left: lengths[phase] / 1000, progress: 0, key: "idle" };

  let spent = Math.max(0, (timer.pausedAt ? Date.parse(timer.pausedAt) : now) - Date.parse(timer.startedAt));
  const cycle = lengths.focus + lengths.break;
  round += Math.floor(spent / cycle);
  spent %= cycle;
  if (spent >= lengths[phase]) {
    spent -= lengths[phase];
    if (phase === "break") round += 1;
    phase = phase === "focus" ? "break" : "focus";
  }
  return {
    state: timer.pausedAt ? "paused" : "running",
    phase,
    round,
    left: Math.ceil((lengths[phase] - spent) / 1000),
    progress: Math.min(100, (spent / lengths[phase]) * 100),
    key: `${phase}-${round}`,
  };
}

/** The timer to show after a message or a reload arrives: whichever is newer. */
export function newerTimer(a: RoomTimer, b: RoomTimer): RoomTimer {
  return b.version >= a.version ? b : a;
}
