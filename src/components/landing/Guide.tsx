"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { actionMs, Buddy, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { FIDGETS, LINES } from "@/components/buddy/BuddyCompanion";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Icon } from "@/components/ui";
import { onCue, type GuideCue } from "./guide-bus";
import { LANDING_STOPS } from "./stops";

/** He is drawn at this size and scaled to the perch he is on: its data-size, or its width. */
const DRAWN = 160;
const DOCK_SIZE = 72;
const FLIGHT_MS = 950;
const MOOD_MS = 2600;
/** How far his feet sink into the edge he stands on, as a share of his size. */
const SINK = 0.04;
const PHONE = 720;

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** On phones a hint from the corner steps aside after this long, so it doesn't cover the page. */
const CORNER_MS = 7000;

/** What a section last asked for. */
type Desk = Pick<GuideCue, "hint" | "pose" | "feel" | "strict">;

interface Bubble {
  text: string;
  key: number;
}

/**
 * Buddy, showing visitors round. He stands on the current section's perch, flies to the next one as they scroll, and
 * waits in the corner while that perch is off screen, still saying what to press. His bubble has a button to the next
 * stop.
 */
export function Guide() {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState(0);
  const [flying, setFlying] = useState(false);
  const [flip, setFlip] = useState(true);
  const [mood, setMood] = useState<BuddyMood | null>(null);
  const [action, setAction] = useState<BuddyAction | null>(null);
  const [desks, setDesks] = useState<Record<string, Desk>>({});
  const [docked, setDocked] = useState(false);
  const [stale, setStale] = useState("");
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [quiet, setQuiet] = useState(false);
  const timers = useRef<{ mood?: number; act?: number }>({});

  const stop = LANDING_STOPS[at];
  const desk = desks[stop.id];
  const strict = desk?.strict === true && !flying;
  const pose = desk?.pose ?? null;
  const feel = mood ?? desk?.feel ?? null;

  const act = (cue: Omit<GuideCue, "stop" | "hint" | "pose" | "feel" | "strict">) => {
    if (cue.say) setBubble((b) => ({ text: cue.say!, key: (b?.key ?? 0) + 1 }));
    if (cue.mood) {
      window.clearTimeout(timers.current.mood);
      setAction(null);
      setMood(cue.mood);
      timers.current.mood = window.setTimeout(() => setMood(null), MOOD_MS);
    } else if (cue.action) {
      window.clearTimeout(timers.current.act);
      setAction(cue.action);
      timers.current.act = window.setTimeout(() => setAction(null), actionMs(cue.action));
    }
  };
  const onEvent = useEffectEvent((cue: GuideCue) => {
    const { stop: from, hint, pose: held, feel: felt, strict: glasses } = cue;
    setDesks((all) => {
      const next: Desk = { ...all[from] };
      if (hint !== undefined) next.hint = hint;
      if (held !== undefined) next.pose = held;
      if (felt !== undefined) next.feel = felt;
      if (glasses !== undefined) next.strict = glasses;
      return { ...all, [from]: next };
    });
    if (from !== stop.id) return;
    // A new hint shows at once instead of waiting for his last words to go.
    if (hint && !cue.say) setBubble(null);
    act(cue);
  });
  useEffect(() => onCue((cue) => onEvent(cue)), []);

  const arrive = useEffectEvent((i: number, first: boolean) => {
    setFlying(false);
    const { say, mood: m, action: a } = LANDING_STOPS[i];
    act({ say: first ? say : undefined, mood: m, action: a });
  });
  const leave = useEffectEvent((i: number, moved: boolean, on: boolean) => {
    setAt(i);
    setDocked(!on);
    if (moved) setBubble(null);
    setFlying(!reduce);
  });
  const land = useEffectEvent(() => setFlying(false));

  /* Where he is, frame by frame. Everything here writes styles directly; React only hears about changes of state. */
  useEffect(() => {
    let raf = 0;
    let place = "";
    let last = -1;
    let greeted = -1;
    const visited = new Set<number>();
    let from = { x: 0, y: 0, s: 0.5 };
    let now = { x: window.innerWidth, y: window.innerHeight * 0.3, s: 0.5 };
    let start = -1;
    let faces = true;

    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      const el = box.current;
      const b = body.current;
      if (!el || !b) return;
      const w = document.documentElement.clientWidth;
      const h = window.innerHeight;
      const phone = w < PHONE;

      let i = 0;
      LANDING_STOPS.forEach((s, n) => {
        const r = document.getElementById(s.id)?.getBoundingClientRect();
        if (r && r.top <= h * 0.55) i = n;
      });
      const perch = document.querySelector<HTMLElement>(`#${LANDING_STOPS[i].id} [data-perch]`);
      const r = perch?.getBoundingClientRect();
      const size = Number((phone && perch?.dataset.sizePhone) || perch?.dataset.size || r?.width || DOCK_SIZE);
      // He stays on his perch until his face would slip under the menu.
      const on = !!r && r.width > 0 && r.top - size * 0.72 > 60 && r.top < h - 8;
      const goal = on
        ? { x: r.left + (r.width - size) * Number((phone && perch!.dataset.xPhone) || perch!.dataset.x || 1), y: r.top - size * (1 - SINK), s: size / DRAWN }
        : { x: w - DOCK_SIZE - (phone ? 8 : 24), y: h - DOCK_SIZE - 10, s: DOCK_SIZE / DRAWN };

      const next = `${i}${on ? "p" : "d"}`;
      if (next !== place) {
        place = next;
        from = now;
        start = time;
        leave(i, i !== last, on);
        last = i;
      }
      const t = reduce ? 1 : Math.min(1, (time - start) / FLIGHT_MS);
      const k = ease(t);
      const lift = Math.min(120, Math.hypot(goal.x - from.x, goal.y - from.y) * 0.22);
      now = {
        x: from.x + (goal.x - from.x) * k,
        y: from.y + (goal.y - from.y) * k - Math.sin(k * Math.PI) * lift,
        s: from.s + (goal.s - from.s) * k,
      };
      if (t === 1 && start >= 0) {
        start = -1;
        if (greeted !== i) {
          greeted = i;
          arrive(i, !visited.has(i));
          visited.add(i);
        } else land();
      }
      if (start < 0) now = goal;

      const px = now.s * DRAWN;
      el.style.transform = `translate(${now.x.toFixed(1)}px, ${now.y.toFixed(1)}px)`;
      el.style.setProperty("--size", `${px.toFixed(1)}px`);
      el.style.setProperty("--room", `${Math.round(el.dataset.side === "right" ? w - now.x - px - 18 : now.x - 12)}px`);
      b.style.transform = `scale(${now.s.toFixed(4)})`;
      // He talks towards the middle of the page, unless the perch says that side is taken.
      el.dataset.side = (on && perch!.dataset.side) || (now.x + px / 2 > w / 2 ? "left" : "right");
      el.dataset.ready = "true";
      const left = on && perch!.dataset.face ? perch!.dataset.face === "left" : now.x + px / 2 > w / 2;
      if (left !== faces) {
        faces = left;
        setFlip(left);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  useEffect(() => {
    if (!bubble) return;
    const t = window.setTimeout(() => setBubble(null), 4200 + bubble.text.length * 55);
    return () => window.clearTimeout(t);
  }, [bubble]);

  const text = bubble?.text ?? (desk?.hint === undefined ? stop.hint : desk.hint) ?? null;
  const showing = `${stop.id}${docked}${text}`;
  useEffect(() => {
    const t = window.setTimeout(() => setStale(showing), CORNER_MS);
    return () => window.clearTimeout(t);
  }, [showing]);

  /* Small signs of life between stops. */
  const fidget = useEffectEvent(() => {
    if (!flying && !mood && !action && !pose && !desk?.feel && !strict) act({ action: pick(FIDGETS) });
  });
  useEffect(() => {
    if (reduce) return;
    const iv = window.setInterval(() => fidget(), 7000);
    return () => window.clearInterval(iv);
  }, [reduce]);

  const next = LANDING_STOPS[at + 1];
  return (
    <div ref={box} className="ld-guide" data-stop={stop.id} data-docked={docked || undefined} data-stale={stale === showing || undefined}>
      <button
        ref={body}
        type="button"
        className="ld-guide-body"
        aria-label="Pet Buddy"
        onClick={() => {
          setQuiet(false);
          setStale("");
          act({ mood: "love", say: pick(LINES.pet) });
        }}
      >
        <Buddy
          size={DRAWN}
          mood={strict ? "focused" : (feel ?? "happy")}
          strict={strict}
          action={flying ? "leap" : feel ? null : (action ?? pose)}
          flip={flip}
          trackPointer={!flying && !strict}
        />
      </button>
      {text && !flying && !quiet && (
        <div key={stop.id === "top" ? "top" : text} className="ld-bubble">
          <p key={text}>{text.split("*").map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</p>
          <div className="ld-bubble-row">
            {next ? (
              <a href={`#${next.id}`}>Next: {next.label}</a>
            ) : (
              <Link href="/signup">Start today</Link>
            )}
            <button type="button" aria-label={"Hide Buddy\u2019s messages"} onClick={() => setQuiet(true)}>
              <Icon name="x" size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="sr-only" role="status">
        {quiet ? "" : text?.replaceAll("*", "")}
      </div>
    </div>
  );
}
