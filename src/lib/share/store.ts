"use client";

import { useSyncExternalStore } from "react";
import type { ShareCard } from "./card";
import { NOTHING_REMINDED, type ReminderKind, type ReminderLog, type ReminderLook } from "./reminders";

/* ---------- What this device has shown, per account ---------- */

const KEY = "sb-reminders";
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
let cached: { user: string; raw: string | null; log: ReminderLog } | null = null;

export function readLog(user: string): ReminderLog {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(`${KEY}:${user}`);
  } catch {
    // Storage is closed to us (private mode): what this tab knows.
    return cached?.user === user ? cached.log : NOTHING_REMINDED;
  }
  if (cached?.user === user && cached.raw === raw) return cached.log;
  let log = NOTHING_REMINDED;
  try {
    if (raw) log = { ...NOTHING_REMINDED, ...(JSON.parse(raw) as Partial<ReminderLog>) };
  } catch {
    // A damaged entry starts over.
  }
  cached = { user, raw, log };
  return log;
}

export function writeLog(user: string, log: ReminderLog) {
  if (log === readLog(user)) return;
  let raw: string | null = JSON.stringify(log);
  try {
    window.localStorage.setItem(`${KEY}:${user}`, raw);
  } catch {
    raw = cached?.user === user ? cached.raw : null;
  }
  cached = { user, raw, log };
  changed();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(KEY)) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** The reminder that waits in the bell, and the day it is for. */
export function useBellReminder(user: string): ReminderLog["bell"] {
  return useSyncExternalStore(subscribe, () => readLog(user).bell, () => null);
}

/* ---------- The one on screen now ---------- */

export interface Reminder {
  kind: ReminderKind;
  look: ReminderLook;
  key: string;
  text: string;
  /** The research behind the text, when it quotes some. */
  source?: { name: string; href: string };
  /** The button that takes him up on it. */
  yes: string;
  /** Opened to look at it (?remind=stats): nothing is remembered. */
  sample: boolean;
}
let now: Reminder | null = null;
export function sayReminder(next: Reminder | null) {
  if (now === next) return;
  now = next;
  changed();
}
export const useReminder = (): Reminder | null => useSyncExternalStore(subscribe, () => now, () => null);

/* ---------- Opening a share window, from any screen ---------- */

/** What the window is for. The week's picture is loaded when it doesn't come with one. */
export type ShareRequest = { kind: "stats"; card?: ShareCard } | { kind: "mate" | "tell" } | { kind: "keep"; claimed?: boolean };
let opener: ((request: ShareRequest) => void) | null = null;
/** Opens the window (ShareReminders, in the shell, shows it). */
export const openShare = (request: ShareRequest) => opener?.(request);
export function onOpenShare(fn: (request: ShareRequest) => void): () => void {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}
