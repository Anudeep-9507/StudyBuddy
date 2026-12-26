"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { BuddyAction, BuddyMood } from "@/components/buddy/Buddy";
import { playVoice, type VoiceMood } from "@/lib/buddy-sounds";
import { useBeat } from "./useBeat";

/** What Buddy does, says and sounds like from `at` (ms) on. Moods and acts are his own (Buddy.tsx). */
export interface Beat {
  at: number;
  mood: BuddyMood;
  action?: BuddyAction;
  say?: string;
  voice?: VoiceMood;
  sound?: () => void;
  confetti?: boolean;
}

/** Plays a short scene once. Under reduced motion it opens on the last beat. */
export function useScript<B extends Beat>(write: () => B[]): { at: number; beat: B; said: string | undefined } {
  const [beats] = useState(write);
  const [times] = useState(() => beats.slice(1).map((b) => b.at));
  const at = useBeat(times);
  const beat = beats[at];
  const cue = useEffectEvent(() => {
    beat.sound?.();
    if (beat.say) playVoice(beat.say, beat.voice, beat.sound ? 0.5 : 0.1);
  });
  useEffect(() => cue(), [at]);
  return { at, beat, said: beats.slice(0, at + 1).findLast((b) => b.say)?.say };
}
