"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Confetti } from "@/components/buddy/Confetti";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Button, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { REVISION_DAYS } from "@/lib/landing/memory";
import { playFinish, playStop } from "@/lib/tour/sounds";
import { createDissolve, type Dissolve } from "./dissolve";
import { cueBuddy } from "./guide-bus";

const WORDS = ["Don\u2019t let", "it fade."];
/** How much of the headline goes before each revision. Less every time, and never so much that it can't be read. */
const FADES = [0.52, 0.44, 0.35, 0.26, 0.17];
/** Long enough to read Buddy's hello before anything moves. */
const FIRST_MS = 3600;
const PAUSE_MS = 1900;
const FADE_MS = 2300;
const RETURN_MS = 620;
const SLIPPING = ["Oh no, they\u2019re slipping away!", "Oh! There it goes again\u2026", "It\u2019s slipping, but slower.", "Hm, it\u2019s hardly moving now.", "One last wobble\u2026"];
const PRESS = ["A day has passed. Press *Revise*!", "Day 3. Press *Revise* again!", "A week in. Press *Revise* once more!", "Day 14. Nearly there, press *Revise*!", "Day 30. The last one. Press *Revise*!"];
const CHEERS = ["Got it back!", "See? It held on longer.", "Slower every time.", "Nearly permanent!"];

const hex = (name: string, el: HTMLElement): [number, number, number] => {
  const n = parseInt(getComputedStyle(el).getPropertyValue(name).trim().slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * The page's opening: the headline forgets itself, the way a topic does, and each revision brings it back for longer.
 * Without WebGL or with reduced motion the headline stays whole and the days can still be tapped through.
 */
export function HeroFade() {
  const reduce = useReducedMotion();
  const words = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** Revisions done so far, and whether the next one is due. */
  const [done, setDone] = useState(0);
  const [due, setDue] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const goal = useRef({ from: 0, to: 0, start: 0, ms: 1, flash: 0 });
  const finished = done === REVISION_DAYS.length;

  /* The canvas: set up once, then drawn while the headline is on screen and moving. */
  useEffect(() => {
    const c = canvas.current;
    const h = words.current;
    if (reduce || !c || !h) return;
    let dissolve: Dissolve | null = null;
    let raf = 0;
    let live = true;
    let seen = true;
    const forgetAt = (now: number) => {
      const g = goal.current;
      const t = Math.min(1, Math.max(0, (now - g.start) / g.ms));
      return g.from + (g.to - g.from) * (g.to > g.from ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3);
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!seen || !dissolve) return;
      const flash = Math.max(0, 1 - (now - goal.current.flash) / 700);
      dissolve.draw(forgetAt(now), goal.current.flash ? flash : 0, now / 1000);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      setDrawn(false);
      cancelAnimationFrame(raf);
    };
    const ro = new ResizeObserver(() => dissolve?.layout());
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
    });
    void document.fonts.ready.then(() => {
      if (!live) return;
      dissolve = createDissolve(c, Array.from(h.querySelectorAll<HTMLElement>("[data-line]")), hex("--ink", h), hex("--primary", h));
      if (!dissolve) return;
      dissolve.layout();
      dissolve.draw(0, 0, 0);
      setDrawn(true);
      ro.observe(h);
      io.observe(h);
      c.addEventListener("webglcontextlost", lost);
      raf = requestAnimationFrame(frame);
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      c.removeEventListener("webglcontextlost", lost);
      dissolve?.dispose();
      setDrawn(false);
    };
  }, [reduce]);

  /* The days go by until the next revision is due. */
  useEffect(() => {
    if (finished) return;
    const wait = done ? PAUSE_MS : FIRST_MS;
    const fade = window.setTimeout(() => {
      goal.current = { ...goal.current, from: 0, to: FADES[done], start: performance.now(), ms: FADE_MS };
      if (!reduce) cueBuddy({ stop: "top", hint: SLIPPING[done], pose: "worry" });
    }, wait);
    const ready = window.setTimeout(() => {
      setDue(true);
      cueBuddy({ stop: "top", hint: PRESS[done], pose: "point" });
    }, wait + (reduce ? 0 : FADE_MS * 0.95));
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(ready);
    };
  }, [done, finished, reduce]);

  const revise = () => {
    const now = performance.now();
    goal.current = { from: FADES[done], to: 0, start: now, ms: RETURN_MS, flash: now };
    setDue(false);
    setDone(done + 1);
    if (done + 1 === REVISION_DAYS.length) {
      playFinish();
      cueBuddy({ stop: "top", hint: null, pose: null, say: "Five short visits, and it stays. That\u2019s the whole trick!", mood: "celebrate" });
    } else {
      playStop(done);
      cueBuddy({ stop: "top", hint: null, pose: null, say: CHEERS[done], mood: "cheer" });
    }
  };
  const again = () => {
    goal.current = { from: 0, to: 0, start: 0, ms: 1, flash: 0 };
    setDone(0);
  };

  return (
    <div className="ld-hero-in">
      {finished && <Confetti />}
      <div className="ld-hero-top">
        <h1 ref={words} className={cx("ld-words", drawn && "is-drawn")}>
          {WORDS.map((w, i) => (
            <span key={w} className="ld-words-line">
              <span data-line>{w}</span>
              {i === 0 && " "}
            </span>
          ))}
          <canvas ref={canvas} aria-hidden="true" />
        </h1>
        {/* Buddy stands here and points at the button. */}
        <div className="ld-call">
          <span className="ld-call-perch" data-perch data-x="0" data-side="right" data-face="right" />
          {finished ? (
            <Button variant="soft" className="ld-revise" icon="restart" onClick={again}>
              Again
            </Button>
          ) : (
            <Button variant="soft" className={cx("ld-revise", due && "ld-ask")} icon="repeat" disabled={!due} onClick={revise}>
              Revise
            </Button>
          )}
        </div>
      </div>

      <div className="ld-hero-foot">
        <div className="ld-pitch">
          <p>StudyBuddy plans your day, times your focus and brings every topic back before you lose it.</p>
          <div className="ld-cta">
            <Link className="sb-btn sb-btn-primary ld-btn" href="/sign-up">
              Start day one
            </Link>
            <a className="ld-quiet-link" href="#syllabus">
              See how a day works
            </a>
          </div>
        </div>

        <div className="ld-ladder">
          <ol aria-label="Revision days">
            {REVISION_DAYS.map((d, i) => (
              <li key={d} className={cx(i < done && "is-done", i === done && !finished && (due ? "is-due" : "is-next"))}>
                <i>{i < done && <Icon name="check" size={14} />}</i>
                <span>Day {d}</span>
              </li>
            ))}
          </ol>
          <p>{finished ? "Five short visits in a month, and it holds." : due ? `Day ${REVISION_DAYS[done]}. Time to bring it back.` : reduce ? `Next: day ${REVISION_DAYS[done]}.` : "Time passes. The words slip."}</p>
        </div>
      </div>
    </div>
  );
}
