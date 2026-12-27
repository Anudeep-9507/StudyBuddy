"use client";

import type { BuddyAction, BuddyMood } from "@/components/buddy/Buddy";

/** Something a section tells Buddy about what the visitor did, or still has to do. */
export interface GuideCue {
  /** The section it comes from. While Buddy is elsewhere he only remembers its hint, pose, feeling and glasses. */
  stop: string;
  /** Said once, now. */
  say?: string;
  mood?: BuddyMood;
  action?: BuddyAction;
  /** What to press next, its name between *stars*. He keeps showing it until it changes; null when there is nothing left to do. */
  hint?: string | null;
  /** Held until it changes. */
  pose?: BuddyAction | null;
  /** The same, for a mood instead of an act. */
  feel?: BuddyMood | null;
  /** Glasses and pointer on or off. */
  strict?: boolean;
}

const listeners = new Set<(cue: GuideCue) => void>();

export const cueBuddy = (cue: GuideCue) => listeners.forEach((fn) => fn(cue));

export function onCue(fn: (cue: GuideCue) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
