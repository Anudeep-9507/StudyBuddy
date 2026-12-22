"use client";

import { useEffect, useState } from "react";
import { Confetti } from "@/components/buddy/Confetti";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Icon, type IconName } from "@/components/ui";
import { hoursText, project, type OnboardingAnswers } from "@/lib/onboarding/plan";
import { addDays } from "@/lib/study-loop/dates";
import { examDay } from "@/lib/study-loop/exam";

const COUNT_MS = 1500;

/** Counts up to `to` once, easing out. */
function useCountUp(to: number): number {
  const reduce = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / COUNT_MS);
      setN(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduce]);
  return reduce ? to : n;
}

const HOW: { icon: IconName; title: string; text: string }[] = [
  { icon: "timer", title: "Focus slots", text: "Plan the day and the timer tracks every minute." },
  { icon: "repeat", title: "Revision", text: "Topics come back before you forget them." },
  { icon: "flame", title: "Streaks", text: "Hit your goal and watch the flame grow." },
];

/** The pay-off: what their own goal adds up to, next to today's pace. Every number comes from their answers. */
export function Ready({ answers, today, first }: { answers: Partial<OnboardingAnswers>; today: string; first: string }) {
  const nowMinutes = answers.nowMinutes ?? 0;
  const goalMinutes = answers.goalMinutes ?? 60;
  const p = project({ by: answers.by ?? null, nowMinutes, goalMinutes }, today);
  const count = useCountUp(p.goalHours);
  const target = answers.target?.trim();
  // "152 days to UPSC CSE" reads well; "19 days to Speak Spanish" doesn't, so other goals go in the line below.
  const countdown = p.dated && answers.aim === "exam";
  const end = addDays(today, p.days);
  const gain = p.goalHours - p.nowHours;
  const days = `${p.days} ${p.days === 1 ? "day" : "days"}`;

  return (
    <>
      <Confetti />
      <h1 className="ob-title" tabIndex={-1}>
        {countdown ? `${days} to ${target || "your exam"}` : `${first}, here\u2019s your next ${days}`}
      </h1>
      <p className="ob-lead">
        {!countdown && target ? `${target}: this` : "This"} is what {hoursText(goalMinutes)} a day adds up to.
      </p>

      <section className="ob-sum" aria-label="What your goal adds up to">
        <p className="ob-sum-hours">
          <span className="sr-only">{p.goalHours.toLocaleString("en-GB")}</span>
          <span aria-hidden="true">{count.toLocaleString("en-GB")}</span> <small>{p.goalHours === 1 ? "hour" : "hours"} of focus</small>
        </p>
        {gain > 0 && (
          <p className="ob-sum-gain">
            {nowMinutes === 0 ? "All of them new." : `${gain.toLocaleString("en-GB")} more than at today\u2019s pace.`}
          </p>
        )}
        <Climb now={gain > 0 ? nowMinutes / goalMinutes : null} />
        <div className="ob-climb-ends">
          <span>Today</span>
          <span>{examDay(end, today)}</span>
        </div>
      </section>

      <ul className="ob-how" aria-label="How StudyBuddy helps">
        {HOW.map((h) => (
          <li key={h.title}>
            <Icon name={h.icon} size={20} />
            <span>
              <strong>{h.title}</strong>
              {h.text}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

const W = 560;
const H = 150;
const TOP = 22;
const BASE = 142;

/** Hours adding up day by day: the goal, and today's pace under it when the goal is higher. */
function Climb({ now }: { now: number | null }) {
  const nowY = now === null ? null : BASE - (BASE - TOP) * now;
  return (
    <svg className="ob-climb" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Your goal climbs to its total by the last day">
      <path className="ob-climb-base" d={`M0 ${BASE} H${W}`} />
      <path className="ob-climb-area" d={`M8 ${BASE} L${W - 24} ${TOP} V${BASE} Z`} />
      {nowY !== null && now! > 0 && (
        <>
          <path className="ob-climb-now" d={`M8 ${BASE} L${W - 24} ${nowY}`} />
          <text className="ob-climb-label" x={W - 34} y={Math.min(nowY + 22, BASE - 6)} textAnchor="end">
            Today&rsquo;s pace
          </text>
        </>
      )}
      <path className="ob-climb-goal" pathLength={1} d={`M8 ${BASE} L${W - 24} ${TOP}`} />
      <g className="ob-climb-flag">
        <circle cx={W - 24} cy={TOP} r={14} />
        <path d={`M${W - 28} ${TOP + 7} V${TOP - 7} L${W - 17} ${TOP - 3} L${W - 28} ${TOP + 1}`} />
      </g>
    </svg>
  );
}
