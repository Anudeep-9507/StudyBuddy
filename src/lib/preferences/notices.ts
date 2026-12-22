"use client";

import { useSyncExternalStore } from "react";

/**
 * Which notifications this device has shown: `read` ones lose their dot on the bell, `sent` ones have already
 * gone out as a browser notification. Kept in localStorage, so every tab agrees and none sends one twice.
 */
interface NoticeLog {
  read: string[];
  sent: string[];
}

const KEY = "sb-notices";
/** Old ids are dropped past this many; a day has far fewer. */
const KEEP = 200;
const EMPTY: NoticeLog = { read: [], sent: [] };
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: NoticeLog } = { raw: null, value: EMPTY };

function readLog(): NoticeLog {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cached.value;
  }
  if (raw === cached.raw) return cached.value;
  let value = EMPTY;
  try {
    if (raw) value = { ...EMPTY, ...(JSON.parse(raw) as Partial<NoticeLog>) };
  } catch {
    /* A damaged entry starts over. */
  }
  cached = { raw, value };
  return value;
}

/** Adds ids to a list. Returns the ones that weren't on it yet. */
export function markNotices(list: keyof NoticeLog, ids: string[]): string[] {
  const log = readLog();
  const fresh = ids.filter((id) => !log[list].includes(id));
  if (!fresh.length) return fresh;
  const value = { ...log, [list]: [...log[list], ...fresh].slice(-KEEP) };
  const raw = JSON.stringify(value);
  try {
    window.localStorage.setItem(KEY, raw);
    cached = { raw, value };
  } catch {
    /* Private mode or storage full: remembered for this page only. */
    cached = { ...cached, value };
  }
  listeners.forEach((fn) => fn());
  return fresh;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useReadNotices(): string[] {
  return useSyncExternalStore(subscribe, readLog, () => EMPTY).read;
}

export type Permission = NotificationPermission | "unsupported";
const readPermission = (): Permission => ("Notification" in window ? Notification.permission : "unsupported");
function subscribePermission(fn: () => void) {
  listeners.add(fn);
  // The student can also change it in the browser's own settings; look again when they come back.
  window.addEventListener("focus", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("focus", fn);
  };
}

/** Whether the browser lets StudyBuddy notify (null while rendering on the server), and a way to ask, from a click. */
export function useNotificationPermission(): [Permission | null, () => void] {
  const permission = useSyncExternalStore(subscribePermission, readPermission, () => null);
  const ask = () => {
    if (readPermission() === "default") void Notification.requestPermission().then(() => listeners.forEach((fn) => fn()));
  };
  return [permission, ask];
}
