"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyMood } from "@/components/buddy/Buddy";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { AWAY_LINES } from "@/components/buddy/away-lines";
import { notify, ringAlarm } from "@/lib/study-loop/alarm";
import { useServerClock } from "@/lib/study-loop/clock";
import { focusState, useSharedFocus, type FocusPhase } from "@/lib/study-loop/focus-store";

const NUDGE_MS = 3 * 60_000;
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * Buddy on a screen other than Today while a session is open: strict (specs, stick, no roaming) during focus,
 * relaxed on a break, and he speaks up when a block or break ends here. The alarm rings here too, since
 * Today's timer isn't on screen to ring it. `enabled` is false on Today, which runs its own timer.
 */
export function useAwayFocus(enabled: boolean): { mood?: BuddyMood; event: BuddyEvent | null } {
  const shared = useSharedFocus();
  const now = useServerClock();
  const state = enabled && shared && now ? focusState(shared, now) : null;
  const [event, setEvent] = useState<BuddyEvent | null>(null);
  const seen = useRef<{ key: string; phase: FocusPhase } | null>(null);
  const seq = useRef(0);

  const say = useEffectEvent((type: BuddyEvent["type"], lines: string[]) => {
    setEvent({ type, id: `away-${++seq.current}`, say: pick(lines) });
  });

  // Arrival, and every change of block or break while here.
  const key = state && shared ? `${shared.id}:${state.phase}:${state.segment}` : null;
  const onChange = useEffectEvent(() => {
    if (!state || !shared || !key) {
      seen.current = null;
      return;
    }
    const before = seen.current;
    seen.current = { key, phase: state.phase };
    if (before?.key === key) return;
    const m = state.minutesLeft;
    if (!before) {
      // Just arrived on this screen.
      if (state.phase === "focus") say("away-focus", AWAY_LINES.arriveFocus(m, shared.topic));
      else if (state.phase === "break") say("away-break", AWAY_LINES.arriveBreak(m));
      else if (state.phase === "break-over") say("away-focus", AWAY_LINES.breakOver());
      else say("away-done", AWAY_LINES.done());
      return;
    }
    // Something ended while they were here.
    ringAlarm();
    if (state.phase === "break") {
      notify("Break time", "Look away from the screen for a bit.");
      say("away-break", AWAY_LINES.breakStarts(m));
    } else if (state.phase === "focus") {
      notify("Back to focus", m ? `${m} min of focus.` : "Your next block has started.");
      say("away-focus", AWAY_LINES.focusResumes(m));
    } else if (state.phase === "break-over") {
      notify("Break\u2019s over", "Your focus timer is waiting for you.");
      say("away-focus", AWAY_LINES.breakOver());
    } else {
      notify("Session done", "Open Today to log it.");
      say("away-done", AWAY_LINES.done());
    }
  });
  useEffect(() => {
    const t = setTimeout(onChange, 0);
    return () => clearTimeout(t);
  }, [key]);

  // A stern nudge every few minutes while they linger here mid-focus.
  const focusing = state?.phase === "focus";
  const nudge = useEffectEvent(() => {
    if (state?.phase === "focus") say("away-focus", AWAY_LINES.nudge(state.minutesLeft));
  });
  useEffect(() => {
    if (!focusing) return;
    const t = setInterval(nudge, NUDGE_MS);
    return () => clearInterval(t);
  }, [focusing]);

  return { mood: focusing ? "focused" : undefined, event };
}
