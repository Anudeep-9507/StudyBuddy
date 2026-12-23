"use client";

import { useRef, useState, type CSSProperties } from "react";
import { hoursText, OPEN_ENDED_DAYS, project } from "@/lib/onboarding/plan";
import { cueBuddy } from "./guide-bus";

const MIN = 15;
const MAX = 240;
const SLOT = 45;

/* One star a day, climbing from left to right. Fixed, so server and browser agree. */
const scatter = (n: number) => (Math.imul(n + 1, 2654435761) >>> 0) / 2 ** 32;
const mixed = (n: number) => scatter(Math.imul(n + 7, 48271) ^ (n << 9));
const STARS = Array.from({ length: OPEN_ENDED_DAYS }, (_, i) => {
  const t = i / (OPEN_ENDED_DAYS - 1);
  const stray = (mixed(i) - 0.5) * 34;
  return { x: 2 + t * 96, y: Math.min(96, Math.max(4, 84 - t * 66 + stray)), size: 0.7 + mixed(i + 200) * 0.8 };
});

const lineFor = (minutes: number) =>
  minutes <= 30 ? "Small and daily beats big and rare." : minutes <= 75 ? "One good hour. I like how you think." : minutes <= 150 ? "Now that\u2019s a sky!" : "All in! I\u2019ll be in charge of the breaks.";

/** What a daily goal comes to in 90 days: the same sum the app does after sign-up. */
export function DaysScene() {
  const [minutes, setMinutes] = useState(60);
  const said = useRef("");
  const [touched, setTouched] = useState(false);
  const hours = project({ by: null, goalMinutes: minutes, nowMinutes: 0 }, "2026-01-01").goalHours;
  const slots = Math.round((hours * 60) / SLOT);

  return (
    <>
      <div className="ld-stars" aria-hidden="true" style={{ "--bright": (minutes / MAX) ** 0.5 } as CSSProperties}>
        {STARS.map((s, i) => (
          <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, "--s": s.size, "--i": i } as CSSProperties} />
        ))}
      </div>
      <div className="ld-days-in">
        <h2>Small days add up.</h2>
        <p className="ld-sum" aria-live="polite">
          <strong>{hours}</strong> hours in {OPEN_ENDED_DAYS} days
        </p>
        <div className="ld-slider">
          <input
            id="ld-minutes"
            type="range"
            className={touched ? undefined : "ld-ask-thumb"}
            data-perch
            data-size="104"
            data-size-phone="72"
            data-x={((minutes - MIN) / (MAX - MIN)).toFixed(3)}
            min={MIN}
            max={MAX}
            step={15}
            value={minutes}
            style={{ "--at": `${((minutes - MIN) / (MAX - MIN)) * 100}%` } as CSSProperties}
            aria-valuetext={`${hoursText(minutes)} a day`}
            onChange={(e) => {
              const next = Number(e.target.value);
              setMinutes(next);
              const say = lineFor(next);
              if (!touched) setTouched(true);
              if (say !== said.current) cueBuddy({ stop: "days", hint: null, say, mood: "cheer" });
              said.current = say;
            }}
          />
          <label htmlFor="ld-minutes">
            <strong>{hoursText(minutes)}</strong> a day
          </label>
          <p>That is {slots} slots of {SLOT} minutes. Every star is one day.</p>
        </div>
      </div>
    </>
  );
}
