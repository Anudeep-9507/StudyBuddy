"use client";

import { useSyncExternalStore } from "react";
import { serverClock } from "./clock";
import { breakView, computeTimer, type TimerSession } from "./timer";

/**
 * The open focus session, shared by every screen in the browser. Today publishes it whenever it changes; the
 * top bar seeds it from the server on a full page load. Other screens read it, so Buddy stays strict while focus
 * runs even off Today, and the alarm still rings there. Kept in localStorage so other browser tabs agree.
 */
export interface SharedFocus {
  id: string;
  timer: TimerSession;
  topic: string | null;
  /** Its slot is mandatory, so stopping early doesn't mark it done. */
  mandatory?: boolean;
}

const KEY = "sb-focus";
const listeners = new Set<() => void>();
let current: SharedFocus | null | undefined;
let raw: string | null = null;

function read(): SharedFocus | null {
  if (current !== undefined) return current;
  try {
    raw = localStorage.getItem(KEY);
    current = raw ? (JSON.parse(raw) as SharedFocus) : null;
  } catch {
    current = null;
  }
  return current;
}

export function publishFocus(focus: SharedFocus | null) {
  const next = focus ? JSON.stringify({ id: focus.id, timer: focus.timer, topic: focus.topic, mandatory: !!focus.mandatory }) : null;
  if (next === raw && current !== undefined) return;
  raw = next;
  current = focus ? (JSON.parse(next!) as SharedFocus) : null;
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: this tab still knows.
  }
  for (const l of listeners) l();
}

function subscribe(fn: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    current = undefined;
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** Calls `fn` when another tab started, changed or finished the session. */
export function onFocusElsewhere(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function useSharedFocus(): SharedFocus | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Where the shared session stands right now. */
export type FocusPhase = "focus" | "break" | "break-over" | "done";
export interface FocusState {
  phase: FocusPhase;
  /** Minutes left in this focus block or break (rounded up), or null for a stopwatch. */
  minutesLeft: number | null;
  /** The planned segment it is in, so a change of block can be noticed. -1 for a stopwatch or a taken break. */
  segment: number;
}

export function focusState(f: SharedFocus, now = serverClock.now()): FocusState {
  const rest = breakView(f.timer, now);
  if (rest) return { phase: rest.over ? "break-over" : "break", minutesLeft: Math.ceil(rest.remaining / 60), segment: -1 };
  const v = computeTimer(f.timer, now);
  if (v.finished) return { phase: "done", minutesLeft: 0, segment: v.segmentIndex };
  return {
    phase: v.mode === "break" ? "break" : "focus",
    minutesLeft: v.segmentIndex < 0 ? null : Math.ceil(v.remaining / 60),
    segment: v.segmentIndex,
  };
}
