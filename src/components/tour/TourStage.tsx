"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { actionMs, Buddy, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { isBuddyAloft, landBuddy, liftBuddy, spotOf } from "@/components/buddy/flight";
import { Confetti } from "@/components/buddy/Confetti";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Button } from "@/components/ui";
import { Icon, type IconName } from "@/components/ui/Icon";
import { closeBuddySounds, muteBuddy, playFinish, playFly, playHello, playStop, playTap, playVoice, useBuddyMuted } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { useRingingBreak } from "@/lib/study-loop/break-alarm";
import { placeTour, scrollFor, type Box } from "@/lib/tour/place";
import { isTouring, moveTour, startTour, stopTour, type TourState } from "@/lib/tour/state";
import { STOPS } from "@/lib/tour/stops";
import { Sketch } from "./Sketch";
import "./tour.css";

/** How far Buddy's feet sink into the card's top edge. */
const SINK = 8;
/** His distance from the card's end. */
const INSET = 18;
/** A page gets this long to show the part we came for; then the whole page is lit instead. */
const PAGE_WAIT_MS = 8000;

/** What the light follows: a tab in the menu, a part of the page, or nothing. */
type Aim = { kind: "tab" | "part"; selectors: string[] } | null;

const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

/** The first match that is on screen. Next keeps recent pages in the document, hidden, so a plain query can find those. */
function seen(selectors: string[]): Element | null {
  for (const s of selectors) {
    for (const el of document.querySelectorAll(s)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}
function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}

const LOOP: { icon: IconName; label: string }[] = [
  { icon: "book", label: "Add topics" },
  { icon: "clock", label: "Plan slots" },
  { icon: "timer", label: "Focus" },
  { icon: "repeat", label: "Revise" },
];

/** Today's own "Add slot" button, pressed for them once the tour is out of the way. */
async function openSlotForm() {
  for (let i = 0; i < 40; i++) {
    await wait(100);
    const add = window.location.pathname === "/today" && seen([".st-schedule-tools .st-btn-tint"]);
    if (add) return (add as HTMLElement).click();
  }
}

/**
 * The tour itself. The page is dimmed except for the part being explained; Buddy flies there, first tapping the
 * menu tab when it is on another page, and stands on a card that says one thing about it.
 */
export function TourStage({ tour }: { tour: TourState }) {
  const { phase, step } = tour;
  const router = useRouter();
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const pet = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const aim = useRef<Aim>(null);
  /** Where he was last seen, so he can fly from there when the tour ends. */
  const spot = useRef<ReturnType<typeof spotOf> | null>(null);

  const scene = `${phase}-${step}`;
  /** The scene Buddy has arrived at. Until it is the current one he is on his way and the card is away. */
  const [arrived, setArrived] = useState<string | null>(null);
  const here = arrived === scene;
  const [facing, setFacing] = useState<"left" | "right">("left");
  const [action, setAction] = useState<BuddyAction | null>(null);
  /** The pointer is on Skip, and Buddy minds. */
  const [leaving, setLeaving] = useState(false);
  const muted = useBuddyMuted();

  const stop = STOPS[step];
  const big = phase !== "run";

  /* ---------- The way to each stop ---------- */

  useEffect(() => {
    let live = true;
    const go = async () => {
      if (phase !== "run") {
        aim.current = null;
        if (phase === "done" && window.location.pathname !== "/today") router.push("/today");
        // Straight from the questions he is still in the air, and comes down on this card.
        const flownIn = phase === "offer" && isBuddyAloft();
        await wait(flownIn ? 450 : phase === "offer" ? 900 : 350);
        if (!live) return;
        if (flownIn) {
          window.scrollTo({ top: 0, behavior: "instant" });
          await landBuddy(() => pet.current?.querySelector(".bd"));
        }
        if (!live) return;
        setArrived(scene);
        if (phase === "offer") {
          playHello();
          playVoice("Got one minute?", "happy", 0.5);
        } else playFinish();
        return;
      }
      playFly();
      if (window.location.pathname !== stop.href) {
        aim.current = { kind: "tab", selectors: [`.sb-nav a[href="${stop.href}"]`, `.sb-tabbar a[href="${stop.href}"]`] };
        await wait(reduce ? 500 : 800);
        if (!live) return;
        playTap();
        router.push(stop.href);
        await wait(250);
      }
      const until = performance.now() + PAGE_WAIT_MS;
      while (live && (window.location.pathname !== stop.href || !seen(stop.target.slice(0, 1))) && performance.now() < until) await wait(80);
      if (!live) return;
      // Let a page that has just arrived settle before measuring it.
      await wait(120);
      if (!live) return;
      const el = seen(stop.target);
      const view = { w: window.innerWidth, h: window.innerHeight };
      if (el) {
        const top = scrollFor(boxOf(el), view, window.scrollY, document.documentElement.scrollHeight - view.h);
        window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
      }
      aim.current = { kind: "part", selectors: stop.target };
      await wait(reduce ? 60 : 650);
      if (!live) return;
      setArrived(scene);
      playStop(step);
      playVoice(stop.title, stop.mood, 0.4);
    };
    void go();
    return () => {
      live = false;
    };
  }, [scene, phase, step, stop, router, reduce]);

  /* ---------- Keeping the light and the card in place, frame by frame ---------- */

  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let end: "left" | "right" = "left";
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const g = guide.current;
      const p = pet.current;
      const l = light.current;
      if (!g || !p || !l) return;
      const view = { w: window.innerWidth, h: window.innerHeight };
      const size = { w: g.offsetWidth, h: g.offsetHeight };
      const buddy = p.offsetWidth;
      const a = aim.current;
      const el = a && seen(a.selectors);
      const box = el ? boxOf(el) : null;
      let at = placeTour(box, view, size, buddy - SINK);
      if (box && a?.kind === "tab") {
        const low = box.y > view.h / 2;
        at = { x: box.x + box.w / 2 - buddy / 2 - INSET, y: low ? box.y - buddy - 6 : box.y + box.h + 8, hole: { x: box.x - 3, y: box.y - 3, w: box.w + 6, h: box.h + 6 }, buddy: "left" };
      }
      const centred = !box;
      const petX = centred ? (size.w - buddy) / 2 : at.buddy === "left" ? INSET : size.w - buddy - INSET;
      g.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
      p.style.transform = `translateX(${Math.round(petX)}px)`;
      l.dataset.off = String(!at.hole);
      if (at.hole) {
        l.style.left = `${Math.round(at.hole.x)}px`;
        l.style.top = `${Math.round(at.hole.y)}px`;
        l.style.width = `${Math.round(at.hole.w)}px`;
        l.style.height = `${Math.round(at.hole.h)}px`;
      } else {
        l.style.width = "0";
        l.style.height = "0";
      }
      spot.current = spotOf(p.querySelector(".bd") ?? p);
      if (at.buddy !== end) {
        end = at.buddy;
        setFacing(end);
      }
      // The first placement jumps; everything after it glides.
      if (++frames === 3 && root.current) root.current.dataset.live = "true";
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ---------- Buddy's acts ---------- */

  const act: BuddyAction | null = big ? (phase === "offer" ? "wave" : "dance") : (stop.action ?? null);
  useEffect(() => {
    if (!here) return;
    root.current?.querySelector<HTMLElement>("[data-primary]")?.focus({ preventScroll: true });
    if (!act) return;
    const on = window.setTimeout(() => setAction(act), 250);
    const off = window.setTimeout(() => setAction(null), 250 + actionMs(act));
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
      setAction(null);
    };
  }, [here, act]);

  let mood: BuddyMood = big ? "happy" : stop.mood;
  if (!here) mood = "happy";
  else if (leaving) mood = "sad";
  // He celebrates first and dances after, since a dance needs his calm face.
  else if (phase === "done" && !action) mood = "celebrate";

  /* ---------- The page underneath, the keyboard, and ways out ---------- */

  useEffect(() => {
    const app = document.querySelector<HTMLElement>(".sb-app");
    const el = root.current;
    if (app) app.inert = true;
    const still = (e: WheelEvent) => e.preventDefault();
    el?.addEventListener("wheel", still, { passive: false });
    window.addEventListener("popstate", stopTour);
    return () => {
      if (app) app.inert = false;
      el?.removeEventListener("wheel", still);
      window.removeEventListener("popstate", stopTour);
      // Back to his perch on the page, once the page has picked one for him.
      if (spot.current && !isTouring()) {
        liftBuddy(spot.current);
        void wait(420)
          .then(() => landBuddy(() => document.querySelector(".bd-roamer .bd-pet .bd")))
          .then(closeBuddySounds);
      }
      document.querySelector<HTMLElement>("#main")?.focus({ preventScroll: true });
    };
  }, []);

  // A break that ends during the tour has buttons to press on the page.
  const ringing = useRingingBreak() !== null;
  useEffect(() => {
    if (ringing) stopTour();
  }, [ringing]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") return stopTour();
    if (!here) return;
    if (e.key === "ArrowRight" && phase === "run") moveTour(1);
    if (e.key === "ArrowLeft" && phase === "run" && step > 0) moveTour(-1);
    if (e.key !== "Tab") return;
    // Tab goes round the card.
    const buttons = Array.from(root.current?.querySelectorAll<HTMLElement>("button") ?? []);
    const i = buttons.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  /* ---------- Drawing ---------- */

  const flying = !here && phase === "run";
  const mind = () => {
    if (!leaving) playVoice("Aw, sure?", "sad", 0);
    setLeaving(true);
  };
  const mindSkip = { onPointerEnter: mind, onPointerLeave: () => setLeaving(false), onFocus: mind, onBlur: () => setLeaving(false) };

  return createPortal(
    <div ref={root} className={cx("tr", `is-${phase}`)}>
      <div ref={light} className="tr-light" data-off="true" />
      {phase === "done" && here && <Confetti />}
      <div ref={guide} className={cx("tr-guide", here && "is-here")}>
        <div ref={pet} className="tr-pet">
          <div key={flying ? `fly-${scene}` : "stand"} className={cx("tr-hop", flying && "is-flying")}>
            <Buddy
              size={big ? 112 : 84}
              mood={mood}
              strict={here && mood === "focused"}
              action={flying ? "leap" : leaving ? null : action}
              flip={!big && facing === "left" && here}
            />
          </div>
        </div>
        <div key={scene} className="tr-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
          {phase === "offer" && (
            <>
              <h2 id="tour-title">Got one minute?</h2>
              <p id="tour-text">{leaving ? "Aw, sure? It\u2019s only a minute." : "Let me show you how StudyBuddy gets you to your goal."}</p>
              <Button data-primary fullWidth className="tr-go sb-next" onClick={() => startTour("welcome")}>
                Take the 1-minute tour
              </Button>
              <button type="button" className="tr-skip" onClick={stopTour} {...mindSkip}>
                Skip for now
              </button>
            </>
          )}
          {phase === "run" && (
            <>
              <div className="tr-top">
                <div className="tr-steps" role="img" aria-label={`Stop ${step + 1} of ${STOPS.length}`}>
                  {STOPS.map((s, i) => (
                    <i key={s.id} className={i < step ? "is-done" : i === step ? "is-now" : undefined} />
                  ))}
                </div>
                <button
                  type="button"
                  className="sb-sound"
                  aria-label={muted ? "Turn tour sounds on" : "Turn tour sounds off"}
                  onClick={() => muteBuddy(!muted)}
                >
                  <Icon name={muted ? "sound-off" : "sound"} size={16} />
                </button>
              </div>
              <Sketch id={stop.id} />
              <h2 id="tour-title">{stop.title}</h2>
              <p id="tour-text">{stop.text}</p>
              <div className="tr-actions">
                <button type="button" className="tr-skip" onClick={stopTour}>
                  Skip tour
                </button>
                {step > 0 && (
                  <Button variant="ghost" onClick={() => moveTour(-1)}>
                    Back
                  </Button>
                )}
                <Button data-primary className="sb-next" onClick={() => moveTour(1)}>
                  {step === STOPS.length - 1 ? "Finish" : "Next"}
                </Button>
              </div>
            </>
          )}
          {phase === "done" && (
            <>
              <h2 id="tour-title">You&rsquo;ve got this!</h2>
              <p id="tour-text">Four small steps a day. That&rsquo;s how big goals happen.</p>
              <ol className="tr-loop">
                {LOOP.map((l, i) => (
                  <li key={l.label} style={{ "--i": i } as React.CSSProperties}>
                    <span>
                      <Icon name={l.icon} size={20} />
                    </span>
                    {l.label}
                  </li>
                ))}
              </ol>
              <Button
                data-primary
                fullWidth
                className="tr-go sb-next"
                onClick={() => {
                  stopTour();
                  void openSlotForm();
                }}
              >
                {tour.from === "welcome" ? "Plan my first slot" : "Plan a slot"}
              </Button>
              <button type="button" className="tr-skip" onClick={stopTour}>
                I&rsquo;ll look around first
              </button>
              <p className="tr-tip">Touch me any time. You can drag me around, too.</p>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
