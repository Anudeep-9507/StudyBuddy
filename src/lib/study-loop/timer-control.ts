"use client";

import { useSyncExternalStore } from "react";
import { serverClock } from "./clock";
import { publishFocus, type SharedFocus } from "./focus-store";
import { reach } from "./reach";
import { changeSessionTimer, finishSession } from "./server/actions";
import { playSlotDone } from "./slot-done";
import { changeTimer, isBreakSlot, type TimerChange } from "./timer";
import { playTimerSound, type TimerSound } from "./timer-sounds";

/**
 * Lets the shell press the timer's buttons (Resume focus on the alarm, and the floating timer). Today owns the running
 * timer while it is on screen, so it takes over with `takeTimerControl`; on other screens the change goes straight to the
 * server.
 */
export interface TimerOwner {
  /** Both resolve to an error message, which Today has shown already, or null. */
  change: (change: TimerChange) => Promise<string | null>;
  finish: (ranOut: boolean) => Promise<string | null>;
}
let owner: TimerOwner | null = null;

export function takeTimerControl(next: TimerOwner): () => void {
  owner = next;
  return () => {
    if (owner === next) owner = null;
  };
}

/** What a timer button sounds like. */
export function soundOf(change: TimerChange): TimerSound {
  return change === "break" || change === "resume" || change === "restart" ? change : "adjust";
}

/**
 * Applies a timer button from anywhere. Resolves to an error message, or null when it worked. When Today handles it, it
 * shows the message itself; only the floating timer, which is looked at while Today isn't, wants it as well (`repeat`).
 */
export async function pressTimer(focus: SharedFocus, change: TimerChange, { repeat = false } = {}): Promise<string | null> {
  if (owner) {
    const error = await owner.change(change);
    return repeat ? error : null;
  }
  playTimerSound(soundOf(change));
  publishFocus({ ...focus, timer: changeTimer(focus.timer, change, serverClock.now()) });
  try {
    const res = await changeSessionTimer(focus.id, change);
    if (res.ok) {
      serverClock.sync(res.serverNow);
      publishFocus({ ...focus, timer: res.timer });
      return null;
    }
    publishFocus(res.ended ? null : focus);
    return res.error;
  } catch {
    publishFocus(focus);
    return "Couldn\u2019t reach StudyBuddy. Open Today and try again.";
  }
}

/**
 * Ends the session from anywhere and logs it, as Finish on Today does. `ranOut`: the timer got to its end by itself.
 * Resolves to an error message, or null.
 */
export async function finishTimer(focus: SharedFocus, ranOut: boolean): Promise<string | null> {
  if (owner) return owner.finish(ranOut);
  const res = await reach(finishSession(focus.id, ranOut));
  if (!res.ok && !res.ended) return res.error;
  publishFocus(null);
  if (!res.ok) return null;
  if (!isBreakSlot(focus.timer) && res.slotDone) playSlotDone(focus.id);
  // A break that ran out has rung its alarm.
  else if (!isBreakSlot(focus.timer) || !ranOut) playTimerSound("stop");
  return null;
}

/** The slot Today would start now, so the alarm at the end of a break slot and the floating timer can offer it. */
export interface NextUp {
  title: string;
  isBreak: boolean;
  /** Resolves to an error message, which Today has shown already, or null. */
  start: () => Promise<string | null>;
}
let nextUp: NextUp | null = null;
const nextListeners = new Set<() => void>();

export function offerNextUp(next: NextUp): () => void {
  const set = (value: NextUp | null) => {
    nextUp = value;
    nextListeners.forEach((l) => l());
  };
  set(next);
  return () => {
    if (nextUp === next) set(null);
  };
}

function subscribeNext(fn: () => void) {
  nextListeners.add(fn);
  return () => {
    nextListeners.delete(fn);
  };
}

/** Null while the timer runs, when no slot is left, and on every screen but Today. */
export function useNextUp(): NextUp | null {
  return useSyncExternalStore(subscribeNext, () => nextUp, () => null);
}
