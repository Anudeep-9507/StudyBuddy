"use client";

import { Buddy, CLIMB_MS } from "@/components/buddy/Buddy";
import { OPEN } from "@/components/buddy/BuddyHands";
import { Confetti } from "@/components/buddy/Confetti";
import { Icon } from "@/components/ui/Icon";
import { playClimb, playPath } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import type { Closer } from "@/lib/study-loop/closer";
import { weekdayShort } from "@/lib/study-loop/dates";
import type { StreakDay } from "@/lib/study-loop/streak";
import { CountUp } from "./CountUp";
import { useScript } from "./useScript";
import "./streak-day.css";

const STEP_AT = 900;
const UP = STEP_AT + CLIMB_MS;

/** The last three days as steps: where each one is, and how high. */
const STEPS = [
  { x: 14, top: 226 },
  { x: 66, top: 204 },
  { x: 118, top: 182 },
];
const WIDE = 50;
/** The way from today's step up to the flag. */
const DOTS = [
  [184, 186],
  [202, 181],
  [220, 175],
  [237, 167],
  [252, 158],
  [266, 148],
  [279, 139],
];

/**
 * Buddy climbs one step, today's, on the way to a flag with the student's own exam or goal on it. The sun comes up, the
 * way ahead lights up and the days to go tick down by one. Then he holds up a hand: `fived` is the student's in it.
 */
export function CloserStage({ closer, days, fived }: { closer: Closer; days: readonly StreakDay[]; fived: boolean }) {
  const { at, beat, said } = useScript(() => [
    { at: 0, mood: "idle", action: "look", say: "Where\u2019s that flag?", voice: "curious" },
    { at: STEP_AT, mood: "idle", action: "climb", sound: playClimb },
    { at: UP, mood: "celebrate", say: closer.say, voice: "celebrate", sound: playPath, confetti: true },
    { at: UP + 2300, mood: "idle", action: "highfive" },
  ]);
  const up = at >= 2;
  return (
    <div className={cx("sk-stage sd-stage sd-climb", up && "is-up", fived && "is-fived")}>
      {(beat.confetti || fived) && <Confetti key={fived ? "five" : "up"} />}
      <p key={said} className="sk-bubble" aria-live="polite">
        {fived ? "Yes! Same time tomorrow?" : said}
      </p>
      <span className="sd-target">
        <Icon name="flag" size={14} />
        <span>{closer.target}</span>
      </span>
      <svg className="sd-scene" viewBox="0 0 360 290" aria-hidden="true">
        <circle className="sd-sun" cx={286} cy={136} r={46} />
        <path className="sd-hill is-far" d="M0 252 C60 214 118 222 170 206 C240 188 262 142 292 130 C318 142 336 172 360 180 V290 H0 Z" />
        <path className="sd-hill" d="M150 290 C176 236 214 202 252 178 C274 164 280 140 292 138 C306 140 312 168 330 181 C342 190 352 194 360 198 V290 Z" />
        <path className="sd-hill is-near" d="M0 262 C80 246 190 262 360 244 V290 H0 Z" />
        {STEPS.map(({ x, top }, i) => {
          const day = days[days.length - 3 + i];
          const today = i === 2;
          const done = day?.status === "completed";
          return (
            <g key={x} className={cx("sd-step", done ? "is-done" : day?.status === "frozen" && "is-frozen", today && "is-today")}>
              <rect x={x} y={top} width={WIDE} height={300 - top} rx={9} />
              <text x={x + WIDE / 2} y={top + 24} textAnchor="middle">
                {day ? weekdayShort(day.day) : ""}
              </text>
              {(done || day?.status === "frozen") && (
                <g transform={`translate(${x + WIDE / 2 - 9} ${top + 32})`}>
                  <Icon name={done ? "check" : "snowflake"} size={18} />
                </g>
              )}
            </g>
          );
        })}
        {DOTS.map(([x, y], i) => (
          <circle key={x} className="sd-dot" cx={x} cy={y} r={3.6} style={{ transitionDelay: `${i * 90}ms` }} />
        ))}
        <g className="sd-goal">
          <path className="sd-goal-pole" d="M292 140 V92" />
          <path className="sd-goal-cloth" d="M292 94 C300 89 308 100 322 94 V114 C308 120 300 109 292 114 Z" />
        </g>
        <g className="sd-walker">
          <g className="sd-hop">
            <Buddy size={96} mood={fived ? "cheer" : beat.mood} action={fived ? undefined : beat.action} />
          </g>
        </g>
        {fived && (
          <>
            <g className="sd-five">
              <g transform="rotate(-24) scale(-1.5 1.5)">{OPEN}</g>
            </g>
            <g className="sd-slap" transform="translate(199 126)">
              {Array.from({ length: 8 }, (_, i) => (
                <path key={i} d="M0 -20 V-34" transform={`rotate(${i * 45})`} />
              ))}
            </g>
          </>
        )}
      </svg>
      <span className="sd-left">
        {closer.left === null ? (
          <>
            <b>+{closer.gained}</b>
            min today
          </>
        ) : closer.left === 0 ? (
          <b className="is-word">Today!</b>
        ) : (
          <>
            <b>
              <CountUp from={closer.left + 1} to={closer.left} run={up} ms={500} />
            </b>
            {closer.left === 1 ? "day to go" : "days to go"}
          </>
        )}
      </span>
    </div>
  );
}
