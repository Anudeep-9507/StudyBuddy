"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Confetti } from "@/components/buddy/Confetti";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Button, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { REVISION_DAYS } from "@/lib/landing/memory";
import { playFinish, playStop } from "@/lib/tour/sounds";
import { createDissolve, type Dissolve } from "./dissolve";
import { cueBuddy, type GuideCue } from "./guide-bus";

/** The opening shows the first three of the app's revision days; the memory chart further down has all of them. */
const HERO_DAYS = REVISION_DAYS.slice(0, 3);
const WORDS = ["Don\u2019t just", "study.", "Remember."];
/** How much of the headline goes before each revision. Less every time, and never so much that it can't be read. */
const FADES = [0.52, 0.37, 0.24];
/** Long enough to read Buddy's hello before anything moves. */
const FIRST_MS = 3600;
/** After a revision: long enough to read what Buddy says about it. */
const PAUSE_MS = 3200;
/** The words hold on longer each time. */
const FADE_MS = [2300, 3000, 3700];
const RETURN_MS = 620;

type Beat = Omit<GuideCue, "stop">;
/** One per revision day: what Buddy says and how he looks as the words fade, and once they are back. */
const FADING: readonly Beat[] = [
  { hint: "Oh no! Those words are starting to slip away\u2026", pose: "worry" },
  { hint: "Still remember these? Let\u2019s make them stick!", feel: "curious" },
  { hint: "One more revisit. You\u2019ve got this!", pose: "highfive" },
];
const BACK: readonly Beat[] = [
  { hint: "Yay! You brought them back!", mood: "cheer" },
  { hint: "See? They\u2019re getting harder to forget!", action: "nod" },
  { hint: "Three quick revisits. A stronger memory. That\u2019s how it sticks!", mood: "celebrate" },
];
/** Under the days. The last one stays once all three are done. */
const CAPTIONS = ["Time passes. The words begin to slip.", "A little reminder brings them back.", "A few revisits make them stick around longer."];

/** Each beat replaces everything the one before it asked for. */
const tell = (beat: Beat) => cueBuddy({ stop: "top", pose: null, feel: null, ...beat });

const hex = (name: string, el: HTMLElement): [number, number, number] => {
  const n = parseInt(getComputedStyle(el).getPropertyValue(name).trim().slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

interface Fade {
  from: number;
  to: number;
  start: number;
  ms: number;
  flash: number;
}
/** How much of the headline is gone at this moment. */
const forgottenAt = (g: Fade, now: number) => {
  const t = Math.min(1, Math.max(0, (now - g.start) / g.ms));
  return g.from + (g.to - g.from) * (g.to > g.from ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3);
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
  const goal = useRef<Fade>({ from: 0, to: 0, start: 0, ms: 1, flash: 0 });
  const finished = done === HERO_DAYS.length;

  /* The canvas: set up once, then drawn while the headline is on screen and moving. */
  useEffect(() => {
    const c = canvas.current;
    const h = words.current;
    if (reduce || !c || !h) return;
    let dissolve: Dissolve | null = null;
    let raf = 0;
    let live = true;
    let seen = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!seen || !dissolve) return;
      const flash = Math.max(0, 1 - (now - goal.current.flash) / 700);
      dissolve.draw(forgottenAt(goal.current, now), goal.current.flash ? flash : 0, now / 1000);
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

  /* The days go by until the next revision is due. Buddy speaks as the words fade; the button and the day light up once they have. */
  useEffect(() => {
    if (finished) return;
    const wait = done ? PAUSE_MS : FIRST_MS;
    const fade = window.setTimeout(() => {
      goal.current = { from: 0, to: FADES[done], start: performance.now(), ms: FADE_MS[done], flash: 0 };
      // Held poses don't show with reduced motion, but a sad face does.
      tell(reduce && done === 0 ? { ...FADING[0], feel: "sad" } : FADING[done]);
    }, wait);
    const ready = window.setTimeout(() => setDue(true), wait + (reduce ? 0 : FADE_MS[done]));
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(ready);
    };
  }, [done, finished, reduce]);

  const revise = () => {
    if (!due) return;
    const now = performance.now();
    goal.current = { from: FADES[done], to: 0, start: now, ms: RETURN_MS, flash: now };
    setDue(false);
    setDone(done + 1);
    tell(BACK[done]);
    if (done + 1 === HERO_DAYS.length) playFinish();
    else playStop(done);
  };
  const again = (e: MouseEvent) => {
    // It takes the place of Revise, so the second half of a double-click there would skip the ending.
    if (e.detail > 1) return;
    goal.current = { from: 0, to: 0, start: 0, ms: 1, flash: 0 };
    setDone(0);
    tell({ hint: null });
  };

  return (
    <div className="ld-hero-in">
      {finished && <Confetti />}
      <div className="ld-hero-top">
        <h1 ref={words} className={cx("ld-words", drawn && "is-drawn")}>
          {WORDS.map((w, i) => (
            <span key={w} className="ld-words-line">
              <span data-line>{w}</span>
              {i < WORDS.length - 1 && " "}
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
          <p>Plan your day, focus on what matters, and revisit every topic before you forget it.</p>
          <div className="ld-cta">
            <Link className="sb-btn sb-btn-primary ld-btn" href="/signup">
              Start today
            </Link>
            <a className="ld-quiet-link" href="#syllabus">
              See how a day works
            </a>
          </div>
        </div>

        <div className="ld-ladder">
          <ol aria-label="Revision days">
            {HERO_DAYS.map((d, i) => (
              <li key={d} className={cx(i < done && "is-done", i === done && !finished && (due ? "is-due" : "is-next"))}>
                <i>{i < done && <Icon name="check" size={14} />}</i>
                <span>Day {d}</span>
              </li>
            ))}
          </ol>
          <p>{CAPTIONS[Math.min(done, CAPTIONS.length - 1)]}</p>
        </div>
      </div>
    </div>
  );
}
