"use client";

import { useSyncExternalStore } from "react";

/**
 * A shared one-second clock aligned to the server's. Session timestamps come from the database, so the browser's
 * clock is corrected by the offset seen at the last server response; a laptop clock that is a few minutes off then
 * doesn't skew the timer.
 */
let offsetMs = 0;
/** The newest server time heard. A screen shown again from the browser's cache brings an older one. */
let newest = 0;
const listeners = new Set<() => void>();
let interval: number | undefined;

function emit() {
  for (const l of listeners) l();
}

export const serverClock = {
  /** Corrected epoch ms. */
  now(): number {
    return Date.now() + offsetMs;
  },
  /** Records the server's time from a response. */
  sync(serverNow: number) {
    if (serverNow <= newest) return;
    newest = serverNow;
    offsetMs = serverNow - Date.now();
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (interval === undefined) interval = window.setInterval(emit, 1000);
    return () => {
      listeners.delete(listener);
      if (!listeners.size && interval !== undefined) {
        window.clearInterval(interval);
        interval = undefined;
      }
    };
  },
};

const snapshot = () => Math.floor(serverClock.now() / 1000) * 1000;

/** The corrected time to the second, or null while rendering on the server. */
export function useServerClock(): number | null {
  return useSyncExternalStore(serverClock.subscribe, snapshot, () => null);
}
