"use client";

import { useSyncExternalStore } from "react";
import { STOPS } from "./stops";

/**
 * Where the tour is. Kept for this browser tab only, so it survives a page change or a refresh and leaves nothing
 * in the account. Null means no tour.
 */
export interface TourState {
  phase: "offer" | "run" | "done";
  step: number;
  /** "welcome" right after onboarding, "settings" when asked for later. */
  from: "welcome" | "settings";
}

const KEY = "sb-tour";
const listeners = new Set<() => void>();
let state: TourState | null = null;
let loaded = false;

/** Whatever storage holds, turned into a state that is safe to show. */
export function parseTour(raw: string | null): TourState | null {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<TourState> | null;
    if (!v || (v.phase !== "offer" && v.phase !== "run" && v.phase !== "done")) return null;
    const step = Number.isInteger(v.step) ? Math.min(Math.max(v.step as number, 0), STOPS.length - 1) : 0;
    return { phase: v.phase, step, from: v.from === "settings" ? "settings" : "welcome" };
  } catch {
    return null;
  }
}

/** The step after or before this one. Next on the last stop is the finish. */
export function stepTour(s: TourState, by: 1 | -1): TourState {
  if (by === 1 && s.step >= STOPS.length - 1) return { ...s, phase: "done" };
  return { ...s, phase: "run", step: Math.max(0, s.step + by) };
}

function read(): TourState | null {
  if (!loaded) {
    loaded = true;
    try {
      state = parseTour(window.sessionStorage.getItem(KEY));
    } catch {
      // Private mode: the tour still runs, it just doesn't survive a refresh.
    }
  }
  return state;
}

function set(next: TourState | null) {
  loaded = true;
  state = next;
  try {
    if (next) window.sessionStorage.setItem(KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // As above.
  }
  listeners.forEach((fn) => fn());
}

/** Buddy asks if they would like the tour. */
export const offerTour = () => set({ phase: "offer", step: 0, from: "welcome" });
export const startTour = (from: TourState["from"]) => set({ phase: "run", step: 0, from });
export const stopTour = () => set(null);
export function moveTour(by: 1 | -1) {
  const s = read();
  if (s) set(stepTour(s, by));
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const isTouring = () => read() !== null;
export function useTour(): TourState | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
