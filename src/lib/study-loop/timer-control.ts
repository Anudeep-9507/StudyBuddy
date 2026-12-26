"use client";

import { useSyncExternalStore } from "react";
import { serverClock } from "./clock";
import { publishFocus, type SharedFocus } from "./focus-store";
import { changeSessionTimer } from "./server/actions";
import { changeTimer, type TimerChange } from "./timer";
import { playTimerSound, type TimerSound } from "./timer-sounds";

/**
 * Lets the shell press the timer's buttons (Resume focus on the alarm). Today owns the running timer while it is on
 * screen, so it takes over with `takeTimerControl`; on other screens the change goes straight to the server.
 */
let owner: ((change: TimerChange) => void) | null = null;

export function takeTimerControl(fn: (change: TimerChange) => void): () => void {
  owner = fn;
  return () => {
    if (owner === fn) owner = null;
  };
}

/** What a timer button sounds like. */
export function soundOf(change: TimerChange): TimerSound {
  return change === "break" || change === "resume" || change === "restart" ? change : "adjust";
}

/** Applies a timer button from anywhere. Resolves to an error message, or null when it worked or Today handles it. */
export async function pressTimer(focus: SharedFocus, change: TimerChange): Promise<string | null> {
  if (owner) {
    owner(change);
    return null;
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

/** The slot Today would start now, so the alarm at the end of a break slot can offer it. */
export interface NextUp {
  title: string;
  isBreak: boolean;
  start: () => void;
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
