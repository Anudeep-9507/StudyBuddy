"use client";

import { oncePerBrowser } from "./once";
import { playTimerSound } from "./timer-sounds";

/** The sound for a completed slot: once per session, whichever screens and tabs notice it. */
export function playSlotDone(sessionId: string): void {
  oncePerBrowser("sb-slot-done", sessionId, () => playTimerSound("complete"));
}
