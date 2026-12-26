"use client";

import type { CSSProperties } from "react";
import { Buddy, TORCH_MS, type BuddyAction } from "@/components/buddy/Buddy";
import { Confetti } from "@/components/buddy/Confetti";
import { playBlaze, playFinish, playTorch } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { dayMinutes, type Streak } from "@/lib/study-loop/streak";
import { gainedLine } from "@/lib/study-loop/streak-moments";
import { BigFlame } from "./StreakParts";
import { useScript } from "./useScript";
import "./streak-day.css";

const DANCES: BuddyAction[] = ["dance", "spin", "flap", "hop"];
const LIT = 400 + TORCH_MS;

/** A short buzz on a phone as the flame goes up. Browsers refuse it before the first tap on the page. */
function buzz() {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([30, 50, 90]);
}

/**
 * A day gained: it is dusk, Buddy swings a torch at yesterday's flame, and the whole stage goes up in light as the
 * number rolls over. The flame is a little bigger every day of the first weeks.
 */
export function GainedStage({ streak, name }: { streak: Streak; name: string | null }) {
  const need = dayMinutes(streak);
  const { at, beat, said } = useScript(() => [
    { at: 0, mood: "idle", say: `${need < 60 ? `${need} minutes` : formatMinutes(need)} in. Ready?`, voice: "curious" },
    { at: 400, mood: "idle", action: "torch", sound: playTorch },
    {
      at: LIT,
      mood: "idle",
      action: "torch",
      sound: () => {
        playBlaze(streak.streak);
        buzz();
      },
    },
    { at: LIT + 750, mood: "celebrate", say: gainedLine(streak.streak, name), voice: "celebrate", sound: playFinish, confetti: true },
    { at: LIT + 3700, mood: "happy", action: DANCES[streak.streak % DANCES.length], confetti: true },
    { at: LIT + 5800, mood: "happy", confetti: true },
  ]);
  const lit = at >= 2;
  const size = 156 + Math.min(24, streak.streak);
  return (
    <div className={cx("sk-stage sd-stage", lit ? "is-warm" : "is-dusk")}>
      <span className="sk-rays" aria-hidden="true" />
      {lit && (
        <span className="sd-embers" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 41 + 7) % 100}%`, animationDelay: `${(i * 0.37) % 2.6}s`, "--drift": `${((i * 23) % 50) - 25}px`, scale: `${0.6 + (i % 4) * 0.25}` } as CSSProperties} />
          ))}
        </span>
      )}
      {lit && <span className="sd-flash" aria-hidden="true" />}
      {beat.confetti && <Confetti key={at} />}
      <p key={said} className="sk-bubble" aria-live="polite">
        {said}
      </p>
      <div className="sk-pair">
        <Buddy size={128} mood={beat.mood} action={beat.action} look={beat.action ? undefined : [2.4, 0.4]} />
        <span className="sd-prize" aria-hidden="true">
          {lit && (
            <>
              <i className="sd-wave" />
              <i className="sd-wave" />
            </>
          )}
          <BigFlame key={lit ? "lit" : "out"} state={lit ? "lit" : "out"} size={size} />
          <b className={cx("sd-number", lit && "is-rolled")}>
            <span>{streak.streak - 1}</span>
            <span>{streak.streak}</span>
          </b>
        </span>
      </div>
    </div>
  );
}
