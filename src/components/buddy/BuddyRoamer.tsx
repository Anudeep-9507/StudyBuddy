"use client";

import { useEffect, useEffectEvent, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { hushBuddy, playClap, playFinish, playOops, playPoke, type PokeSound } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { createPortal } from "react-dom";
import { actionMs, Buddy, STRICT_ACTIONS, type BuddyAction, type BuddyMood } from "./Buddy";
import { EVENTS, FIDGETS, LINES, type BuddyEvent } from "./BuddyCompanion";
import { listenBuddy, type BuddyCue } from "./buddyBus";
import { COPTER_LINES } from "./copter-lines";
import { downwards, fallMs, MISHAPS, nextMishap, sideways, type Mishap } from "./copter-mishaps";
import { inspectThought } from "./inspect-thoughts";
import { countPoke, isLate, liftTold, liftUntold, milestoneLine, nextPoke, POKE_LINES, REMEMBERED, zoneOf } from "./pokes";
import { CUES, SHOO_LINES, STRICT_CUE_LINES, STRICT_LINES, type CueReaction } from "./reactions";
import { isBuddyAloft } from "./flight";
import { useReducedMotion } from "./useReducedMotion";

/**
 * Buddy loose on the page. He stands on the top edge of cards, rows, headings and buttons, walks along an edge,
 * leaps from one to the next, puts his specs on to inspect what he is standing on (it always annoys him), fidgets,
 * naps, and hops over to whatever the student just did to react to it. He lives on a fixed layer, so he follows
 * the page as it scrolls; when his spot leaves the screen he jumps to another.
 */
export interface BuddyRoamerProps {
  /** The app's base mood. "focused" makes him strict: specs on, pointer stick, and he stays home. */
  mood?: BuddyMood;
  event?: BuddyEvent | null;
  /** Pixels while roaming. Kept small so he never crowds the page. */
  size: number;
  /** Pixels while on his home perch. Defaults to size. */
  homeSize?: number;
  muted?: boolean;
  /** A CSS selector for his home perch (Today's timer). He goes back there now and then, and stays while strict. */
  home?: string;
  /** Ms without input before he naps. Default 60000. */
  idleTimeout?: number;
  /** Minimum ms between unprompted lines. Default 40000. */
  chattiness?: number;
  /** Wander the page. Off: he stays on his spot (home, or where he was put) and only fidgets. Default true. */
  roam?: boolean;
  /** React to what the student does (ticks, saves, errors...). Default true. */
  reactive?: boolean;
  /** Something to answer, with its buttons. Stays in his bubble, over anything else he says, until it is taken away. */
  prompt?: {
    key: string;
    text: string;
    actions: ReactNode;
    /** How he brings up something that isn't urgent, in place of his cheer. He stands still until it is answered. */
    act?: BuddyAction;
  } | null;
}

/** Where he stands: on the top edge of an element (a fraction of the way across it), or on the screen's floor. */
interface Spot {
  el: Element | null;
  fx: number;
}
interface Pos {
  x: number;
  y: number;
}
interface Trip {
  from: Pos;
  to: Spot;
  start: number;
  ms: number;
  leap: boolean;
  height: number;
  done?: () => void;
  /** The copter gives out at this point of the flight (0 to 1). */
  fail?: number;
  /** Coming down after the copter gave out, and in which way. */
  fall?: Mishap;
  /** Where he was flying before it gave out; he goes on there once it's mended. */
  resume?: Spot;
}

/** Now and then the head copter gives out mid-flight (never while strict, or on a trip with a job at the end). */
const MISHAP_CHANCE = 0.25;
/**
 * To watch the mishaps without waiting for one: `?buddy=falls` on any page with Buddy makes him fly all the time, and the
 * copter goes wrong in every way in turn. `?buddy=chute` (or any other id in copter-mishaps.ts) shows only that one.
 */
function shownFall(last: Mishap["id"] | null): Mishap | null {
  const want = new URLSearchParams(window.location.search).get("buddy");
  if (want === "falls") return MISHAPS[(MISHAPS.findIndex((m) => m.id === last) + 1) % MISHAPS.length];
  return MISHAPS.find((m) => m.id === want) ?? null;
}

/** Pokes closer together than this are one flurry; at the fifth he has had enough. */
const FLURRY_MS = 600;
const TOO_MANY = 5;
/** How long he holds his palm up for a high five. */
const FIVE_MS = 4500;

/* Big things he can stand on without hiding much: their top edge borders a gap. Small ones he visits now and then. */
const BIG = 'section, article, table, form, aside, [class*="card"], [class*="panel"], [class*="strip"]';
const SMALL = 'h1, h2, h3, button, input, select, textarea, [class*="chip"]';
const PERCHES = `${BIG}, ${SMALL}`;
/** A card itself, not its head or body ("sb-card", "st-card", not "sb-card-body"). */
const WHOLE = /(?:^|-)(?:card|panel|strip)$/;
const isBig = (el: Element) => ["SECTION", "ARTICLE", "TABLE", "FORM", "ASIDE"].includes(el.tagName) || Array.from(el.classList).some((c) => WHOLE.test(c));
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function BuddyRoamer({ mood: baseMood = "idle", event, size: roamSize, homeSize, muted, home, idleTimeout = 60000, chattiness = 40000, roam = true, reactive = true, prompt }: BuddyRoamerProps) {
  const reduce = useReducedMotion();
  const strict = baseMood === "focused";
  const petRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const tailRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const life = useRef({
    spot: { el: null, fx: 0.1 } as Spot,
    pos: null as Pos | null,
    trip: null as Trip | null,
    lastAct: null as BuddyAction | null,
    lastLine: 0,
    said: "",
    /** Whether he is on screen, and the line he is holding until he is. */
    seen: false,
    unsaid: null as string | null,
    lastInput: 0,
    asleep: false,
    reacting: false,
    /** After a fall, until the copter flies again. Pokes don't interrupt it. */
    mending: false,
    /** What went wrong with the copter last time. */
    mishap: null as Mishap["id"] | null,
    /** Pokes in the flurry going on, when the last one came, and his latest answers. */
    pokes: 0,
    pokedAt: 0,
    answers: [] as BuddyAction[],
    /** His palm is up, waiting for a high five. */
    five: false,
    /** When input last woke him from a nap. */
    wokeAt: 0,
    grumpyUntil: 0,
    seq: 0,
    /** Held by the student: where the pointer went down, and his offset from it once lifted. */
    press: null as { id: number; x: number; y: number } | null,
    drag: null as { dx: number; dy: number; x: number; y: number } | null,
    dragged: false,
    /** After a drop he stays put until this time, then heads back to his post. */
    holdUntil: 0,
  });
  const [mounted, setMounted] = useState(false);
  const [action, setAction] = useState<BuddyAction | null>(null);
  const [walking, setWalking] = useState(false);
  const [flip, setFlip] = useState(false);
  const [reaction, setReaction] = useState<{ mood: BuddyMood; key: number } | null>(null);
  const [bubble, setBubble] = useState<{ text: string; key: number; think?: boolean } | null>(null);
  const [asleep, setAsleep] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  // Full size only on his home perch; small everywhere else.
  const [atHome, setAtHome] = useState(false);
  const [dragging, setDragging] = useState(false);
  const size = atHome && homeSize ? homeSize : roamSize;
  const actTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reactTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const mood: BuddyMood = reaction ? reaction.mood : asleep ? "sleepy" : baseMood;

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(t);
  }, []);

  /* ---------- Geometry ---------- */

  function floorY(): number {
    const bar = document.querySelector(".sb-tabbar");
    const r = bar?.getBoundingClientRect();
    return r && r.height > 0 && r.top < window.innerHeight ? r.top : window.innerHeight - 4;
  }
  /** The highest he can go: the top of the window, or under the top bar where that stays in place (phones). */
  function ceilingY(): number {
    const bar = document.querySelector(".sb-header");
    return bar && getComputedStyle(bar).position === "sticky" ? bar.getBoundingClientRect().bottom - size * 0.3 : 0;
  }
  function homeEl(): Element | null {
    return home ? document.querySelector(home) : null;
  }
  function settle(spot: Spot) {
    life.current.spot = spot;
    setAtHome(!!spot.el && spot.el === homeEl());
  }
  /** Top-left of Buddy standing on a spot, in viewport pixels. Null when the spot is gone. */
  function posOf(spot: Spot): Pos | null {
    const foot = size * 0.05;
    if (!spot.el) return { x: spot.fx * Math.max(0, window.innerWidth - size), y: floorY() - size + foot * 0.4 };
    if (!spot.el.isConnected) return null;
    const r = spot.el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    const x = r.width >= size ? r.left + spot.fx * (r.width - size) : r.left + r.width / 2 - size / 2;
    return { x, y: r.top - size + foot };
  }
  function onScreen(p: Pos): boolean {
    return p.y >= ceilingY() + 4 && p.y + size <= floorY() + 2 && p.x >= -size * 0.2 && p.x + size <= window.innerWidth + size * 0.2;
  }
  /** Whether an element makes a good perch right now: big enough, visible, its top edge not covered. */
  function perchable(el: Element): boolean {
    if (el.closest(".bd-roamer, [role=dialog], dialog, .sl-toasts, .sb-tabbar, [role=tab]")) return false;
    const r = el.getBoundingClientRect();
    if (r.width < size * 0.9 || r.height < 18) return false;
    if (r.top - size < ceilingY() + 4 || r.top > floorY() - 12 || r.left < 0 || r.right > window.innerWidth) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 3);
    // Buddy himself standing on the edge doesn't count as covering it.
    return !!hit && (hit === el || el.contains(hit) || !!hit.closest(".bd-roamer"));
  }
  function perches(): Element[] {
    const main = document.querySelector("main") ?? document.body;
    const big = Math.random() < 0.7;
    return Array.from(main.querySelectorAll(big ? BIG : SMALL))
      .slice(0, 400)
      .filter((el) => (!big || isBig(el)) && perchable(el));
  }
  /** A new spot, preferring ones near where he is, so he hops from one thing to the next. */
  function nextSpot(): Spot {
    const s = life.current;
    const here = s.pos ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const h = homeEl();
    if (h && Math.random() < 0.12 && s.spot.el !== h && posOf({ el: h, fx: 1 }) && onScreen(posOf({ el: h, fx: 1 })!)) return { el: h, fx: 1 };
    let list = perches().filter((el) => el !== s.spot.el);
    if (!list.length) list = Array.from((document.querySelector("main") ?? document.body).querySelectorAll(PERCHES)).filter((el) => el !== s.spot.el && (isBig(el) || el.matches(SMALL)) && perchable(el));
    if (!list.length) return { el: null, fx: Math.random() };
    const scored = list
      .map((el) => {
        const r = el.getBoundingClientRect();
        const d = Math.hypot(r.left + r.width / 2 - here.x, r.top - here.y);
        return { el, d };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 7);
    return { el: pick(scored).el, fx: 0.1 + Math.random() * 0.8 };
  }
  /** Somewhere he can walk to without jumping: along his ledge, or onto a neighbour at the same height. */
  function strollSpot(): Spot | null {
    const s = life.current;
    const el = s.spot.el;
    if (el && el !== homeEl()) {
      const r = el.getBoundingClientRect();
      if (r.width >= size * 2.5 && Math.random() < 0.7) {
        const span = r.width - size;
        const now = clamp(s.spot.fx, 0, 1);
        let fx = Math.random();
        if (Math.abs(fx - now) * span < size) fx = now > 0.5 ? Math.random() * 0.35 : 0.65 + Math.random() * 0.35;
        return { el, fx };
      }
      const level = perches().filter((o) => o !== el && Math.abs(o.getBoundingClientRect().top - r.top) < 6);
      if (level.length) return { el: pick(level), fx: 0.1 + Math.random() * 0.8 };
    }
    return null;
  }
  /** The card or section around where something happened, at the point just above it. */
  function spotNear(target: Element): Spot | null {
    let el: Element | null = target;
    for (let i = 0; el && i < 10; i++, el = el.parentElement) {
      if (isBig(el) && perchable(el)) {
        const r = el.getBoundingClientRect();
        const t = target.getBoundingClientRect();
        return { el, fx: r.width > size ? clamp((t.left + t.width / 2 - r.left - size / 2) / (r.width - size), 0, 1) : 0.5 };
      }
    }
    return null;
  }

  /* ---------- Acting ---------- */

  /** One of `lines`, but not the one he said last. */
  function fresh(lines: string[]): string {
    const others = lines.filter((l) => l !== life.current.said);
    return pick(others.length ? others : lines);
  }
  /** Says a line, or with `think` shows it as a thought cloud (what he mutters to himself while inspecting). */
  function sayLine(text: string | null | undefined, force: boolean, think = false) {
    if (!text || muted) return;
    const now = Date.now();
    if (!force && now - life.current.lastLine < chattiness) return;
    life.current.lastLine = now;
    life.current.said = text;
    // Nobody to say it yet (he is still walking in): he says it once he shows.
    if (life.current.seen) setBubble({ text, key: ++life.current.seq, think });
    else life.current.unsaid = text;
  }
  function act(a: BuddyAction, ms = actionMs(a)) {
    clearTimeout(actTimer.current);
    life.current.lastAct = a;
    setAction(a);
    actTimer.current = setTimeout(() => {
      setAction(null);
      setInspecting(false);
    }, ms);
  }
  function travel(to: Spot, done?: () => void, safe = false) {
    const s = life.current;
    const from = s.pos;
    const target = posOf(to);
    if (!from || !target || reduce) {
      settle(to);
      s.trip = null;
      done?.();
      return;
    }
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const dist = Math.hypot(dx, dy);
    const sameLedge = (to.el === s.spot.el || Math.abs(dy) < 6) && Math.abs(dx) < 900;
    if (s.spot.el && s.spot.el === homeEl() && to.el !== s.spot.el) setAtHome(false);
    setFlip(dx < 0);
    setInspecting(false);
    if (sameLedge) {
      setWalking(true);
      const ms = Math.max(400, (Math.abs(dx) / 55) * 1000);
      // Now and then he fiddles with his copter as he strolls.
      if (!strict && !done && ms > 1500 && Math.random() < 0.2) {
        act("tinker", ms);
        if (Math.random() < 0.4) sayLine(pick(COPTER_LINES.tinker), false);
      } else setAction(null);
      s.trip = { from, to, start: performance.now(), ms, leap: false, height: 0, done };
    } else {
      act("leap", 5000);
      s.trip = {
        from,
        to,
        start: performance.now(),
        ms: clamp(800 + dist * 0.9, 900, 1700),
        leap: true,
        height: 30 + Math.min(60, Math.abs(dx) * 0.08) + Math.max(0, dy * -0.15),
        done,
        fail: !safe && !done && !strict && dist > 180 && (shownFall(s.mishap) || Math.random() < MISHAP_CHANCE) ? 0.35 + Math.random() * 0.25 : undefined,
      };
    }
  }
  function arrive(trip: Trip) {
    const s = life.current;
    s.trip = null;
    settle(trip.to);
    setWalking(false);
    if (trip.fall) return crashed(trip.fall, trip.resume);
    if (trip.leap) act("land");
    else setAction(null);
    trip.done?.();
  }
  /** Something goes wrong with the copter in mid-air; then he comes down on whatever is below. */
  function stall(trip: Trip, at: Pos, now: number) {
    const s = life.current;
    s.reacting = true;
    const land = spotBelow(at.x, at.y) ?? { el: null, fx: clamp(at.x / Math.max(1, window.innerWidth - size), 0, 1) };
    const to = posOf(land);
    const drop = to ? to.y - at.y : 0;
    const m = shownFall(s.mishap) ?? nextMishap(drop, s.mishap);
    s.mishap = m.id;
    act(m.trouble, m.troubleMs);
    sayLine(pick(COPTER_LINES[m.troubleLines]), true);
    s.trip = { from: at, to: land, start: now + m.troubleMs + m.hangMs, ms: fallMs(m.path, drop), leap: false, height: 0, fall: m, resume: trip.to };
    clearTimeout(reactTimer.current);
    reactTimer.current = setTimeout(() => {
      act(m.fall, 5000);
      sayLine(pick(COPTER_LINES[m.fallLines]), true);
    }, m.troubleMs);
  }
  /** Got it going again before he hit anything: on he flies, a bit out of breath. */
  function caught(resume: Spot) {
    clearTimeout(reactTimer.current);
    life.current.reacting = false;
    travel(resume, undefined, true);
    sayLine(pick(COPTER_LINES.caught), true);
  }
  /** Down. He takes his time over it (what happens is in copter-mishaps.ts), mends the copter and flies on. */
  function crashed({ after: steps }: Mishap, resume?: Spot) {
    const s = life.current;
    s.reacting = true;
    s.mending = true;
    const run = (i: number) => {
      if (s.drag) return;
      if (i === steps.length) {
        sayLine(pick(COPTER_LINES.fixed), true);
        s.reacting = false;
        s.mending = false;
        const there = resume && posOf(resume);
        if (resume && there && onScreen(there) && roam) travel(resume, undefined, true);
        else act("wave");
        return;
      }
      const [a, lines, chance] = steps[i];
      act(a);
      if (Math.random() < chance) sayLine(pick(COPTER_LINES[lines]), true);
      // Halfway through the repair he mutters how it's going.
      if (a === "repair") reactTimer.current = setTimeout(() => {
        if (s.drag) return;
        sayLine(pick(COPTER_LINES.repairing), true);
        reactTimer.current = setTimeout(() => run(i + 1), actionMs(a) - 2800);
      }, 2800);
      else reactTimer.current = setTimeout(() => run(i + 1), actionMs(a));
    };
    run(0);
  }
  function startReaction(r: Omit<CueReaction, "go" | "then"> & { then?: CueReaction["then"] }, say?: string) {
    const s = life.current;
    clearTimeout(reactTimer.current);
    s.reacting = true;
    s.mending = false;
    s.five = false;
    const line = say ?? (r.lines.length && Math.random() < r.talk ? fresh(r.lines) : null);
    sayLine(line, true);
    const finish = () => {
      setReaction(null);
      if (r.then) startReaction(r.then);
      else s.reacting = false;
    };
    if (r.acts?.length) {
      const a = pick(r.acts);
      setReaction({ mood: "happy", key: ++s.seq });
      act(a);
      reactTimer.current = setTimeout(finish, actionMs(a));
    } else {
      setAction(null);
      setReaction({ mood: r.mood, key: ++s.seq });
      reactTimer.current = setTimeout(finish, r.ms);
    }
  }
  function wakeUp() {
    life.current.asleep = false;
    setAsleep(false);
  }
  function onCue(cue: BuddyCue) {
    const base = CUES[cue.type];
    if (!base) return;
    // Strict: the same moves, but stern lines (or none).
    const stern = STRICT_CUE_LINES[cue.type];
    const r: CueReaction = strict ? { ...base, lines: stern ?? [], talk: stern ? Math.max(base.talk, 0.6) : 0, then: base.then && { ...base.then, lines: [], talk: 0 } } : base;
    wakeUp();
    life.current.lastInput = Date.now();
    const s = life.current;
    if (r.go && cue.target && !strict && !reduce) {
      const spot = spotNear(cue.target);
      const there = spot && posOf(spot);
      if (spot && there && s.pos && spot.el !== s.spot.el && Math.hypot(there.x - s.pos.x, there.y - s.pos.y) < 520) {
        s.reacting = true;
        travel(spot, () => startReaction(r, cue.say));
        return;
      }
    }
    startReaction(r, cue.say);
  }
  const cueEvent = useEffectEvent(onCue);
  const reactEvent = useEffectEvent(startReaction);
  const wakeEvent = useEffectEvent(wakeUp);

  // Cues from the page and the app.
  useEffect(() => (reactive ? listenBuddy((cue) => cueEvent(cue)) : undefined), [reactive]);

  // Events from the screen itself (Today's timer).
  const eventId = event?.id;
  const eventType = event?.type;
  const eventSay = event?.say;
  useEffect(() => {
    const ev = eventType && EVENTS[eventType];
    if (!ev) return;
    const t = setTimeout(() => {
      wakeEvent();
      reactEvent({ mood: ev.mood, ms: ev.ms, lines: ev.lines, talk: 1 }, eventSay);
    }, 0);
    return () => clearTimeout(t);
  }, [eventId, eventType, eventSay]);

  // Bubbles show for 2.6s plus 45ms a character.
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 2600 + bubble.text.length * 45);
    return () => clearTimeout(t);
  }, [bubble]);

  // A prompt gets his full attention.
  const promptKey = prompt?.key;
  const promptAct = prompt?.act;
  useEffect(() => {
    if (!promptKey) return;
    const t = setTimeout(() => {
      wakeEvent();
      reactEvent({ mood: "cheer", acts: promptAct && [promptAct], ms: 3000, lines: [], talk: 0 });
    }, 0);
    return () => clearTimeout(t);
  }, [promptKey, promptAct]);

  // Naps after idleTimeout without input; wakes curious.
  useEffect(() => {
    life.current.lastInput = Date.now();
    const onInput = () => {
      life.current.lastInput = Date.now();
      if (life.current.asleep) {
        life.current.wokeAt = Date.now();
        wakeEvent();
        reactEvent({ mood: "curious", ms: 1400, lines: LINES.wake, talk: 1 });
      }
    };
    const iv = setInterval(() => {
      const s = life.current;
      if (!s.asleep && !strict && !s.trip && Date.now() - s.lastInput > idleTimeout) {
        s.asleep = true;
        setAsleep(true);
      }
    }, 1000);
    window.addEventListener("pointermove", onInput);
    window.addEventListener("keydown", onInput);
    return () => {
      clearInterval(iv);
      window.removeEventListener("pointermove", onInput);
      window.removeEventListener("keydown", onInput);
    };
  }, [strict, idleTimeout]);

  // The frame loop: keeps him glued to his spot as the page scrolls, flies him along trips, and moves the bubble.
  const frame = useEffectEvent((now: number) => {
    const s = life.current;
    let p: Pos | null;
    if (s.drag) {
      p = { x: s.drag.x - s.drag.dx, y: s.drag.y - s.drag.dy };
    } else if (s.trip) {
      const t = s.trip;
      const to = posOf(t.to) ?? t.from;
      const k = clamp((now - t.start) / t.ms, 0, 1);
      // Each kind of fall has its own way down; flights and walks go evenly.
      const e = t.fall ? downwards(t.fall.path, k) : k;
      p = { x: t.from.x + (to.x - t.from.x) * e, y: t.from.y + (to.y - t.from.y) * e - (t.leap ? t.height * 4 * k * (1 - k) : 0) };
      if (t.fall) p.x = clamp(p.x + sideways(t.fall.path, Math.max(0, now - t.start), k) * (flip ? -1 : 1), 0, Math.max(0, window.innerWidth - size));
      const on = t.fall?.catchAt != null && k >= t.fall.catchAt && roam && t.resume ? posOf(t.resume) : null;
      if (t.fail != null && k >= t.fail) stall(t, p, now);
      else if (on && onScreen(on)) {
        s.pos = p;
        caught(t.resume!);
      }
      else if (k >= 1) arrive(t);
    } else {
      p = posOf(s.spot);
      if (!p || !onScreen(p)) {
        // His spot left the screen. Strict: go home if it's there, else the floor. Otherwise, jump to a new one.
        const h = homeEl();
        // His home marker was swapped for a new one (Today's focus buttons became break buttons): follow it.
        const wasHome = !!home && !!s.spot.el && !s.spot.el.isConnected && s.spot.el.matches(home);
        const back = (strict || wasHome) && h ? { el: h, fx: 1 } : null;
        const to = back && posOf(back) && onScreen(posOf(back)!) ? back : strict ? { el: null, fx: 0.92 } : nextSpot();
        if (!s.pos || reduce) {
          settle(to);
          p = posOf(to);
        } else {
          travel(to);
          p = s.pos;
        }
      }
    }
    if (!p) return;
    s.pos = p;
    s.seen = p.x >= -size * 0.2 && p.x + size <= window.innerWidth + size * 0.2 && p.y + size > 0 && p.y < window.innerHeight;
    if (s.seen && s.unsaid) {
      const text = s.unsaid;
      s.unsaid = null;
      setBubble({ text, key: ++s.seq });
    }
    const pet = petRef.current;
    if (pet) pet.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    const b = bubbleRef.current;
    if (b && !s.seen) b.style.transform = "translate(-999px, -999px)";
    else if (b) {
      const bw = b.offsetWidth;
      const bh = b.offsetHeight;
      // On his home perch whatever he says opens away from the timer's buttons beside him, so it never covers them:
      // to their right when there is room, otherwise above them.
      const buttons = atHome ? homeEl()?.parentElement?.getBoundingClientRect() : undefined;
      const clear = buttons ? Math.round(buttons.right + 8) : -Infinity;
      const fitsBeside = !buttons || clear + bw <= window.innerWidth - 8;
      const wanted = buttons ? Math.max(p.x, clear) : p.x + size / 2 - bw / 2;
      const bx = clamp(wanted, 8, window.innerWidth - bw - 8);
      // Under a parachute, his words go above it.
      const head = s.lastAct === "chute" && s.trip ? p.y - size * 0.55 : p.y;
      const top = buttons && (!fitsBeside || bx < clear) ? Math.min(p.y, buttons.top) : head;
      const below = top - bh - 10 < 4;
      const by = below ? p.y + size + 10 : top - bh - 6;
      b.style.transform = `translate(${Math.round(bx)}px, ${Math.round(by)}px)`;
      const tail = tailRef.current;
      if (tail) {
        tail.style.left = `${clamp(p.x + size / 2 - bx, 16, bw - 16)}px`;
        tail.style.top = below ? "-7px" : "auto";
        tail.style.bottom = below ? "auto" : "-7px";
        tail.style.transform = below ? "rotate(225deg)" : "rotate(45deg)";
      }
    }
    const box = boxRef.current;
    if (box && s.spot.el) {
      const r = s.spot.el.getBoundingClientRect();
      box.style.transform = `translate(${Math.round(r.left - 4)}px, ${Math.round(r.top - 4)}px)`;
      box.style.width = `${Math.round(r.width + 8)}px`;
      box.style.height = `${Math.round(r.height + 8)}px`;
    }
  });
  useEffect(() => {
    if (!mounted) return;
    let raf = 0;
    const loop = (now: number) => {
      frame(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [mounted]);

  // First arrival: straight to his home when the page has one on screen (Today's timer buttons), else a spot near the top.
  const enter = useEffectEvent(() => {
    const s = life.current;
    const h = homeEl();
    const homePos = h ? posOf({ el: h, fx: 1 }) : null;
    const to = h && (strict || (homePos && onScreen(homePos))) ? { el: h, fx: 1 } : nextSpot();
    const p = posOf(to);
    // Back from the tour he is still in the air, and lands here himself (flight.tsx).
    if (!p || reduce || isBuddyAloft()) {
      settle(to);
      return;
    }
    // He strolls in from the nearer side of the screen rather than dropping from the sky.
    s.pos = { x: p.x < window.innerWidth / 2 ? -size : window.innerWidth, y: p.y };
    s.spot = { el: null, fx: 0 };
    travel(to);
  });
  useEffect(() => {
    if (!mounted) return;
    const t = setTimeout(enter, 300);
    return () => clearTimeout(t);
  }, [mounted]);

  // Strict: back home, at once.
  const goHome = useEffectEvent(() => {
    const h = homeEl();
    const s = life.current;
    // Focus started while the copter was in bits: the rest of that can wait.
    if (strict && h && !s.drag && (s.mending || s.trip?.fall)) {
      clearTimeout(reactTimer.current);
      s.mending = s.reacting = false;
      s.trip = null;
      setAction(null);
    }
    if (strict && h && !life.current.drag && life.current.spot.el !== h) travel({ el: h, fx: 1 });
  });
  useEffect(() => {
    if (!mounted || !strict) return;
    const t = setTimeout(goHome, 0);
    return () => clearTimeout(t);
  }, [mounted, strict, home]);

  // The life loop: wander, inspect, fidget, chat.
  const step = useEffectEvent(() => {
    const s = life.current;
    if (s.trip || s.drag || s.reacting || s.asleep || reduce || prompt?.act) return;
    const r = Math.random();
    if (strict) {
      // Parked somewhere else because his post was off screen? Go back once it shows again.
      const h = homeEl();
      const there = h && s.spot.el !== h ? posOf({ el: h, fx: 1 }) : null;
      if (there && onScreen(there) && Date.now() > s.holdUntil) return travel({ el: h!, fx: 1 }, () => sayLine(pick(STRICT_LINES.backToPost), false));
      if (r < 0.35) act(pick(STRICT_ACTIONS.filter((a) => a !== s.lastAct)));
      return;
    }
    if (roam && shownFall(s.mishap)) {
      const far = perches().map((el) => ({ el, fx: 0.5 })).filter((to) => {
        const p = posOf(to);
        return p && s.pos && Math.abs(p.y - s.pos.y) > 6 && Math.hypot(p.x - s.pos.x, p.y - s.pos.y) > 180;
      });
      if (far.length) return travel(pick(far));
    }
    if (r < 0.45 && roam) {
      // Mostly a stroll; only now and then a leap to somewhere new.
      const to = strollSpot() ?? (Math.random() < 0.3 ? nextSpot() : null);
      if (to) return travel(to);
    }
    if (r < 0.6 && r >= 0.55) {
      // Checks his copter over and tightens something.
      act("tinker");
      if (Math.random() < 0.5) sayLine(pick(COPTER_LINES.tinker), false);
      return;
    }
    if (r < 0.55 && s.spot.el) {
      setInspecting(true);
      act("inspect");
      // A fussy thought about whatever he is squinting at, every time.
      sayLine(inspectThought(s.spot.el), true, true);
      return;
    }
    if (r < 0.88) return act(pick(FIDGETS.filter((a) => a !== s.lastAct)));
    if (baseMood === "idle" || baseMood === "happy") sayLine(pick(LINES.idle), false);
  });
  useEffect(() => {
    if (!mounted || reduce) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        if (!alive) return;
        step();
        next();
      }, (strict ? 4500 : 3800) + Math.random() * 5000);
    };
    next();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [mounted, reduce, strict]);

  useEffect(
    () => () => {
      clearTimeout(actTimer.current);
      clearTimeout(reactTimer.current);
    },
    [],
  );

  // Poking him: a different answer each time, often one that suits the spot. A flurry of pokes tickles, and too many
  // are too much. A pointer resting on him makes him step aside.
  const shooTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function play(a: BuddyAction & PokeSound, lines: string[]) {
    playPoke(a);
    startReaction({ mood: "happy", acts: [a], ms: 0, lines, talk: 1 });
  }
  function enjoy(lines: string[]) {
    playPoke("love");
    startReaction({ mood: "love", ms: 1700, lines, talk: 1 });
  }
  function poke(e: ReactMouseEvent<HTMLButtonElement>) {
    const s = life.current;
    if (s.dragged) {
      s.dragged = false;
      return;
    }
    const now = Date.now();
    clearTimeout(shooTimer.current);
    if (now < s.grumpyUntil) return;
    s.pokes = now - s.pokedAt < FLURRY_MS ? s.pokes + 1 : 1;
    s.pokedAt = now;
    const startled = s.asleep || now - s.wokeAt < 4000;
    wakeUp();
    const today = countPoke();
    if (s.pokes >= TOO_MANY) return hadEnough(now);
    if (strict) {
      // Without a sound: someone is studying.
      const mood = pick<BuddyMood>(["love", "curious", "angry"]);
      return startReaction({ mood, ms: 1700, lines: s.pokes === 1 ? STRICT_LINES.pet : [], talk: 1 });
    }
    // In the air or mending his copter he only grumbles, and goes on.
    const flying = !!s.trip && (s.trip.leap || s.trip.fall);
    if (flying || s.mending) {
      if (s.pokes === 1) sayLine(fresh(flying ? POKE_LINES.flying : POKE_LINES.mending), true);
      return;
    }
    if (s.five) {
      playClap();
      return startReaction({ mood: "celebrate", ms: 2000, lines: POKE_LINES.fived, talk: 1 });
    }
    if (s.trip && !halt(s.trip)) return enjoy(s.pokes === 1 ? LINES.pet : []);
    // The first touch ever tells them he can be moved. Picking him up says it just as well.
    if (liftUntold()) {
      liftTold();
      return play("giggle", POKE_LINES.lift);
    }
    const milestone = milestoneLine(today);
    if (milestone) {
      playFinish();
      return startReaction({ mood: "celebrate", ms: 2600, lines: [], talk: 0 }, milestone);
    }
    if (s.pokes > 1) return play(s.lastAct === "boop" ? "giggle" : "boop", s.pokes === 3 ? POKE_LINES.quick : []);
    if (startled) {
      s.wokeAt = 0;
      return play("startle", POKE_LINES.startled);
    }
    const r = Math.random();
    if (r < 0.1 && !s.answers.includes("highfive")) {
      remember("highfive");
      return offerFive();
    }
    if (r < 0.2) return enjoy(LINES.pet);
    if (r < 0.35 && isLate(new Date().getHours())) return play("stretch", POKE_LINES.late);
    // A key press has no spot.
    const box = e.currentTarget.getBoundingClientRect();
    const answer = nextPoke(e.detail ? zoneOf((e.clientY - box.top) / box.height) : null, s.answers);
    remember(answer.act);
    play(answer.act, answer.lines);
  }
  function remember(a: BuddyAction) {
    const s = life.current;
    s.answers = [...s.answers, a].slice(-REMEMBERED);
  }
  /** Stops a stroll where he is. False if he can't stand there (between two things). */
  function halt(trip: Trip): boolean {
    const s = life.current;
    const r = trip.to.el?.getBoundingClientRect();
    if (!r || !s.pos || r.width <= size) return false;
    const fx = (s.pos.x - r.left) / (r.width - size);
    const there = posOf({ el: trip.to.el, fx });
    if (fx < 0 || fx > 1 || !there || Math.abs(there.y - s.pos.y) > 2) return false;
    s.trip = null;
    settle({ el: trip.to.el, fx });
    setWalking(false);
    return true;
  }
  /** Too many pokes: he huffs off somewhere else, plays dead or hides. No more pokes until he is done. */
  function hadEnough(now: number) {
    const s = life.current;
    s.pokes = 0;
    const way = strict || s.trip ? "huff" : pick(["huff", "faint", "hide"] as const);
    if (way === "huff") {
      s.grumpyUntil = now + 2600;
      if (!strict) playPoke("huff");
      startReaction({ mood: "angry", ms: 1800, lines: strict ? STRICT_LINES.overpet : LINES.overpet, talk: 1 });
      setTimeout(() => {
        if (!strict && roam && !s.drag) travel(nextSpot());
      }, 1900);
      return;
    }
    const a = way === "faint" ? "faint" : "peekaboo";
    s.grumpyUntil = now + actionMs(a);
    play(a, POKE_LINES[way]);
  }
  /** Holds a palm up. The next poke is the high five; without one he takes it down again. */
  function offerFive() {
    const s = life.current;
    playPoke("highfive");
    startReaction({ mood: "happy", ms: FIVE_MS, lines: POKE_LINES.five, talk: 1 });
    s.five = true;
    act("highfive", FIVE_MS);
    clearTimeout(reactTimer.current);
    reactTimer.current = setTimeout(() => {
      playOops();
      startReaction({ mood: "sad", ms: 1800, lines: POKE_LINES.unfived, talk: 1 });
    }, FIVE_MS);
  }
  function onEnter() {
    clearTimeout(shooTimer.current);
    if (strict || reduce || !roam) return;
    shooTimer.current = setTimeout(() => {
      const s = life.current;
      if (s.trip || Date.now() < s.grumpyUntil) return;
      sayLine(pick(SHOO_LINES), true);
      travel(nextSpot());
    }, 1600);
  }
  function onLeave() {
    clearTimeout(shooTimer.current);
  }

  // Pick him up and put him somewhere else. A press that moves more than a few pixels lifts him;
  // on release he flies down onto whatever is under him.
  function spotBelow(x: number, y: number): Spot | null {
    const mid = x + size / 2;
    const feet = y + size;
    let best: Spot | null = null;
    let bestTop = Infinity;
    const main = document.querySelector("main") ?? document.body;
    for (const el of Array.from(main.querySelectorAll(PERCHES)).slice(0, 500)) {
      if (!(isBig(el) || el.matches(SMALL)) || !perchable(el)) continue;
      const r = el.getBoundingClientRect();
      if (mid < r.left || mid > r.right || r.top < feet - size * 0.6 || r.top >= bestTop) continue;
      bestTop = r.top;
      best = { el, fx: r.width > size ? clamp((x - r.left) / (r.width - size), 0, 1) : 0.5 };
    }
    return best;
  }
  const [dropKey, setDropKey] = useState(0);
  const returnHome = useEffectEvent(() => {
    const s = life.current;
    const h = homeEl();
    if (!h || s.drag || s.spot.el === h) return;
    const there = posOf({ el: h, fx: 1 });
    if (!there || !onScreen(there)) return;
    if (s.trip) return;
    travel({ el: h, fx: 1 }, () => sayLine(pick(strict ? STRICT_LINES.backToPost : LINES.backHome), true));
  });
  // A while after a drop he heads back to his post.
  useEffect(() => {
    if (!dropKey) return;
    const t = setTimeout(returnHome, strict ? 6000 : 20000);
    return () => clearTimeout(t);
  }, [dropKey, strict]);
  function onDown(e: ReactPointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    life.current.press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    // Keep the pointer while it is down, so a quick flick still lifts him.
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const s = life.current;
    if (s.drag) {
      s.drag.x = e.clientX;
      s.drag.y = e.clientY;
      return;
    }
    if (!s.press || s.press.id !== e.pointerId || Math.hypot(e.clientX - s.press.x, e.clientY - s.press.y) < 5) return;
    liftTold();
    // Lift off: he stops whatever he was doing and dangles from the pointer.
    hushBuddy();
    clearTimeout(shooTimer.current);
    clearTimeout(reactTimer.current);
    const at = s.pos ?? { x: e.clientX - size / 2, y: e.clientY - size / 3 };
    s.trip = null;
    s.reacting = false;
    s.mending = false;
    s.five = false;
    s.drag = { dx: s.press.x - at.x, dy: s.press.y - at.y, x: e.clientX, y: e.clientY };
    wakeUp();
    setReaction(null);
    setWalking(false);
    setInspecting(false);
    setAtHome(false);
    setDragging(true);
    act("carried", 600000);
    sayLine(pick(strict ? STRICT_LINES.lifted : LINES.lifted), true);
  }
  function onUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const s = life.current;
    s.press = null;
    if (!s.drag) return;
    const p = { x: s.drag.x - s.drag.dx, y: s.drag.y - s.drag.dy };
    s.drag = null;
    s.dragged = true;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    s.pos = p;
    s.spot = { el: null, fx: 0 };
    s.lastInput = Date.now();
    // He lands on whatever is below, stays a while, then goes back to his post (sooner while focus runs).
    const to = spotBelow(p.x, p.y) ?? nextSpot();
    s.trip = null;
    s.holdUntil = Date.now() + (strict ? 6000 : 20000);
    travel(to, () => sayLine(pick(strict ? STRICT_LINES.dropped : LINES.placed), true));
    setDropKey((k) => k + 1);
    // A drop straight onto the same height is a short walk, not a flight; make sure the dangle ends either way.
    if (!life.current.trip || !life.current.trip.leap) {
      clearTimeout(actTimer.current);
      setAction(null);
    }
    // The click that follows this release is not a pet.
    setTimeout(() => {
      life.current.dragged = false;
    }, 0);
  }
  useEffect(() => () => clearTimeout(shooTimer.current), []);

  if (!mounted) return null;
  return createPortal(
    <div className={cx("bd-roamer", !atHome && "is-small", dragging && "is-dragging", prompt && "has-prompt")}>
      {inspecting && <div ref={boxRef} className="bd-inspected" aria-hidden="true" />}
      {(prompt ?? bubble) && (
        <div key={prompt?.key ?? bubble?.key} ref={bubbleRef} className="bd-roam-bubble" style={{ transform: "translate(-999px, -999px)" }}>
          <div className={cx("bd-bubble", !prompt && bubble?.think && "is-thought")}>
            {prompt?.text ?? bubble?.text}
            {prompt && <div className="bd-bubble-actions">{prompt.actions}</div>}
            <span ref={tailRef} className="bd-bubble-tail" />
          </div>
        </div>
      )}
      <div className="sr-only" role="status" aria-live="polite">
        {prompt?.text ?? bubble?.text ?? ""}
      </div>
      <button
        ref={petRef}
        type="button"
        className="bd-pet"
        onClick={poke}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label="Poke Buddy, or drag him somewhere else"
        style={{ width: `${size}px`, height: `${size}px`, transform: "translate(-200px, -200px)" }}
      >
        <Buddy mood={mood} size={size} action={action} walking={walking} strict={strict} flip={flip} trackPointer={!walking && mood !== "sleepy"} />
      </button>
    </div>,
    document.body,
  );
}
