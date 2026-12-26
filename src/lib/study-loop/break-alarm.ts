"use client";

import { useSyncExternalStore } from "react";
import { readSettings } from "@/lib/preferences/settings";
import { ringAlarm } from "./alarm";
import type { SharedFocus } from "./focus-store";
import type { TimerCue } from "./notices";
import { isBreakSlot, type TimerSession } from "./timer";

/**
 * The alarm for a break that has ended, shared by every StudyBuddy tab in the browser: one tab rings, all of them
 * show the Stop button, and answering it anywhere stops it everywhere. TimerAlarm (in the shell) is the only thing
 * that starts it.
 */
export interface BreakAlarm {
  /** The break it rings for. Kept after the ring so no tab rings twice for the same break. */
  key: string;
  /** The timer as it stood when the break ended; any change to it is an answer. */
  timer: string;
  /** What comes after the break: see TimerCue. */
  after: "waiting" | "focus" | "done";
  topic: string | null;
  /** The break was a slot of its own, so another slot comes next, not the rest of this one. */
  slot?: boolean;
  /** Epoch ms when the ring ends by itself; 0 once answered. */
  until: number;
}

const KEY = "sb-break-alarm";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let current: BreakAlarm | null = null;

function read(): BreakAlarm | null {
  if (raw !== undefined) return current;
  try {
    raw = localStorage.getItem(KEY);
    current = raw ? (JSON.parse(raw) as BreakAlarm) : null;
  } catch {
    raw = null;
    current = null;
  }
  return current;
}

function write(next: BreakAlarm) {
  raw = JSON.stringify(next);
  current = next;
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Private mode: this tab still knows.
  }
  for (const l of listeners) l();
}

function subscribe(fn: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    raw = undefined;
    fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** The timer as a string that changes only when a button changed it, whichever screen or tab it came from. */
export function timerKey(id: string, t: TimerSession): string {
  const segments = t.segments.map((s) => `${s.kind}${s.minutes}`).join(",");
  return [id, t.startedAt, Math.round(t.pausedMs), t.pausedAt ?? "", t.breakMinutes ?? "", segments].join("|");
}

/** The alarm that is ringing, or null. */
export function ringingBreak(): BreakAlarm | null {
  const alarm = read();
  return alarm?.until ? alarm : null;
}
export function useRingingBreak(): BreakAlarm | null {
  return useSyncExternalStore(subscribe, ringingBreak, () => null);
}

/** The last alarm, ringing or answered, so the ring can show that its sound was turned off. */
export function useLastBreakAlarm(): BreakAlarm | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Rings for a break that just ended, unless some tab already did. Returns whether this one rang. */
export function ringForBreak(focus: SharedFocus, cue: TimerCue): boolean {
  if (cue.stage === "break") return false;
  const timer = timerKey(focus.id, focus.timer);
  const key = `${timer}#${cue.stage}${cue.segment}`;
  if (read()?.key === key) return false;
  ringAlarm();
  write({ key, timer, after: cue.stage, topic: focus.topic, slot: isBreakSlot(focus.timer), until: Date.now() + readSettings().alarmSeconds * 1000 });
  return true;
}

/** Stops the alarm in every tab. */
export function answerBreakAlarm() {
  const alarm = ringingBreak();
  if (alarm) write({ ...alarm, until: 0 });
}
