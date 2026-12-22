"use client";

import { chimeDone } from "./alarm";

/** A background tab waits this long, so a StudyBuddy tab the student is looking at plays first. */
const HIDDEN_TAB_WAIT_MS = 1500;
const KEY = "sb-slot-done";
let last: string | null = null;

/** The short sound for a completed slot: once per session, whichever screens and tabs notice it. */
export function playSlotDone(sessionId: string): void {
  const play = () => {
    let heard = last;
    try {
      heard = localStorage.getItem(KEY) ?? last;
      localStorage.setItem(KEY, sessionId);
    } catch {
      // Private mode: this tab still knows.
    }
    if (heard === sessionId || last === sessionId) return;
    last = sessionId;
    chimeDone();
  };
  if (document.visibilityState === "visible") play();
  else window.setTimeout(play, HIDDEN_TAB_WAIT_MS);
}
