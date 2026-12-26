"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { StreakFlame } from "@/components/shell/StreakFlame";
import { Button, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { playFinish, playHello, playStop } from "@/lib/tour/sounds";
import { STREAK_DAY_MINUTES } from "@/lib/study-loop/streak";
import { cueBuddy } from "./guide-bus";

const SLOTS = [
  { at: "8:00 AM", topic: "Respiration", subject: "Biology", minutes: 45 },
  { at: "9:00 AM", topic: "Integrals", subject: "Maths", minutes: 30 },
  { at: "5:30 PM", topic: "The 1848 revolutions", subject: "History", minutes: 25 },
];
const TOTAL = SLOTS.reduce((n, s) => n + s.minutes, 0);
/** A slot runs in a few seconds here. The note under the timer says so. */
const RUN_MS = 5200;

const two = (n: number) => String(n).padStart(2, "0");
const clock = (seconds: number) => `${two(Math.floor(seconds / 60))}:${two(Math.floor(seconds % 60))}`;

/** A day of three slots. Starting one dims the rest of the section, as focus should. */
export function FocusScene() {
  const [done, setDone] = useState(0);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const finished = done === SLOTS.length;
  const slot = SLOTS[Math.min(done, SLOTS.length - 1)];
  const logged = Math.round(SLOTS.slice(0, done).reduce((n, s) => n + s.minutes, 0) + (running ? slot.minutes * progress : 0));

  /** 30 minutes of study light the flame, as in the app. */
  const lit = logged >= STREAK_DAY_MINUTES;

  const end = useEffectEvent(() => {
    setRunning(false);
    setProgress(0);
    setDone(done + 1);
    if (done + 1 === SLOTS.length) {
      playFinish();
      cueBuddy({ stop: "focus", hint: null, say: "Goal met. What a day!", mood: "celebrate", strict: false });
    } else {
      playStop(done + 2);
      cueBuddy({ stop: "focus", hint: `Next up: ${SLOTS[done + 1].topic}. Press *Start*.`, say: done === 0 ? "30 minutes and more. Your flame is lit!" : `${slot.minutes} minutes, logged!`, mood: "cheer", strict: false });
    }
  });
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / RUN_MS);
      setProgress(t);
      if (t < 1) raf = requestAnimationFrame(tick);
      else end();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  // The section itself goes dark, so the heading above dims too.
  useEffect(() => {
    const section = root.current?.closest("section");
    if (section) section.dataset.running = String(running);
  }, [running]);

  return (
    <div ref={root} className="ld-focus" data-perch data-size="128" data-size-phone="72" data-x="0.97">
      <div className="ld-timer">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="92" />
          <circle className="ld-timer-run" cx="100" cy="100" r="92" pathLength={1} strokeDashoffset={finished ? 0 : 1 - progress} transform="rotate(-90 100 100)" />
        </svg>
        <div className="ld-timer-face">
          <p className="ld-timer-topic">{finished ? "All three done" : slot.topic}</p>
          <p className="ld-timer-digits">{finished ? "00:00" : clock(slot.minutes * 60 * (1 - progress))}</p>
          {finished ? (
            <Button
              icon="restart"
              onClick={() => {
                setDone(0);
                cueBuddy({ stop: "focus", hint: "From the top. Press *Start*." });
              }}
            >
              Run it again
            </Button>
          ) : (
            <Button
              className={running ? undefined : "ld-ask"}
              icon={running ? "timer" : "play"}
              disabled={running}
              onClick={() => {
                playHello();
                setRunning(true);
                cueBuddy({ stop: "focus", hint: null, say: "Shh. Focusing.", strict: true });
              }}
            >
              {running ? "Focusing" : "Start"}
            </Button>
          )}
        </div>
      </div>

      <div className="ld-day">
        <ol>
          {SLOTS.map((s, i) => (
            <li key={s.topic} className={cx(i < done && "is-done", i === done && "is-now")}>
              <time>{s.at}</time>
              <span className="ld-slot">
                <strong>{s.topic}</strong>
                <span>
                  {s.subject}, {s.minutes} min
                </span>
              </span>
              <i>
                <Icon name="check" size={16} />
              </i>
            </li>
          ))}
        </ol>
        <div className="ld-goal">
          <p>
            <strong>{logged}</strong> of {TOTAL} min today
          </p>
          <p className={cx("ld-flame", lit && "is-lit")}>
            <StreakFlame />
            {lit ? "1 day" : "0 days"}
          </p>
          <div className="ld-cover" aria-hidden="true">
            <i style={{ transform: `scaleX(${logged / TOTAL})`, transition: running ? "none" : undefined }} />
          </div>
        </div>
        <p className="ld-note">Sped up for this page. Yours runs in real minutes.</p>
      </div>
    </div>
  );
}
