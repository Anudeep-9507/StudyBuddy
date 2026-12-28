"use client";

import { useSyncExternalStore } from "react";

/** The last room event the student has seen on the Rooms screen, per account. Kept in localStorage, so every tab agrees. */
const KEY = "sb-room-seen";
const listeners = new Set<() => void>();
/** For a browser that keeps nothing. */
const memory = new Map<string, number>();

function read(user: string): number | null {
  try {
    const id = window.localStorage.getItem(`${KEY}:${user}`);
    if (id !== null) return Number(id);
  } catch {
    // This tab remembers.
  }
  return memory.get(user) ?? null;
}

/** Everything up to this event has been seen. It never goes back. */
export function markReactions(user: string, upTo: number) {
  const before = read(user);
  if (before !== null && before >= upTo) return;
  memory.set(user, upTo);
  try {
    window.localStorage.setItem(`${KEY}:${user}`, String(upTo));
  } catch {
    // This tab remembers.
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(KEY)) fn();
  };
  listeners.add(fn);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

/** Null until this browser has looked for the first time. */
export function useReactionsSeen(user: string): number | null {
  return useSyncExternalStore(subscribe, () => read(user), () => null);
}
