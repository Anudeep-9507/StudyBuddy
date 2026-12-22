"use client";

import { serverClock } from "./clock";
import { publishFocus, type SharedFocus } from "./focus-store";
import { changeSessionTimer } from "./server/actions";
import { changeTimer, type TimerChange } from "./timer";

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

/** Applies a timer button from anywhere. Resolves to an error message, or null when it worked or Today handles it. */
export async function pressTimer(focus: SharedFocus, change: TimerChange): Promise<string | null> {
  if (owner) {
    owner(change);
    return null;
  }
  publishFocus({ ...focus, timer: changeTimer(focus.timer, change, serverClock.now()) });
  try {
    const res = await changeSessionTimer(focus.id, change);
    if (res.ok) {
      serverClock.sync(res.serverNow);
      publishFocus({ ...focus, timer: res.timer });
      return null;
    }
    publishFocus(focus);
    return res.error;
  } catch {
    publishFocus(focus);
    return "Couldn\u2019t reach StudyBuddy. Open Today and try again.";
  }
}
