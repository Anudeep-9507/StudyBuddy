"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { serverClock } from "./clock";
import type { Streak, StreakMode } from "./streak";

/**
 * The streak, shared by the top bar and Today. The top bar seeds it with every page the server renders and reads it
 * again while the app stays open (see StreakPill).
 */
export interface StreakRead {
  streak: Streak;
  /** Epoch ms, by the server's clock. */
  at: number;
}

let current: StreakRead | null = null;
/** The newest read wins: an answer to an older one is dropped. */
let reading = 0;
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function publishStreak(streak: Streak) {
  reading += 1;
  current = { streak, at: serverClock.now() };
  for (const l of listeners) l();
}

/** Asks the database. Quiet when offline: the next read tries again. */
export async function readStreak(): Promise<void> {
  const mine = ++reading;
  try {
    const { data } = await createClient().rpc("my_streak");
    if (data && mine === reading) publishStreak(data as unknown as Streak);
  } catch {
    // Offline.
  }
}

/** Saves a streak goal. False when it didn't work. */
export async function saveStreakGoal(days: number): Promise<boolean> {
  try {
    const { data, error } = await createClient().rpc("set_streak_goal", { p_days: days });
    if (error || !data) return false;
    publishStreak(data as unknown as Streak);
    return true;
  } catch {
    return false;
  }
}

/** Sets the streak mode for a month. "locked" when it was already set, on another device say. */
export async function saveStreakMode(mode: StreakMode): Promise<"ok" | "locked" | "failed"> {
  try {
    const { data, error } = await createClient().rpc("set_streak_mode", { p_mode: mode });
    if (error?.code === "PT409") {
      await readStreak();
      return "locked";
    }
    if (error || !data) return "failed";
    publishStreak(data as unknown as Streak);
    return "ok";
  } catch {
    return "failed";
  }
}

/** Opens Buddy's goal picker, for whoever has none yet (StreakMoments listens). */
const PICK_EVENT = "sb-pick-streak-goal";
export const pickStreakGoal = () => window.dispatchEvent(new Event(PICK_EVENT));
export function onPickStreakGoal(fn: () => void): () => void {
  window.addEventListener(PICK_EVENT, fn);
  return () => window.removeEventListener(PICK_EVENT, fn);
}

export function useStreak(): StreakRead | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
