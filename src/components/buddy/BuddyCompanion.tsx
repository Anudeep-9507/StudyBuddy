"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { actionMs, Buddy, STRICT_ACTIONS, type BuddyAction, type BuddyMood } from "./Buddy";
import { useReducedMotion } from "./useReducedMotion";

export type BuddyEventType =
  | "welcome"
  | "session-start"
  | "session-done"
  | "goal-done"
  | "break"
  | "distracted"
  | "back"
  | "missed-day"
  | "behind"
  | "revision-due"
  | "streak"
  | "away-focus"
  | "away-break"
  | "away-done";

export interface BuddyEvent {
  type: BuddyEventType;
  /** A new id makes him react, even to the same type. */
  id: string | number;
  /** Your own line, with real numbers from the app. Otherwise one of his. */
  say?: string;
}

export const LINES = {
  idle: [
    "Small steps still count.",
    "Water break? I\u2019ll hold your place.",
    "Posture check! Shoulders down.",
    "You showed up today. That\u2019s the hardest part.",
    "I flipped ahead. The next chapter looks fun.",
  ],
  pet: ["Hehe, that tickles.", "Thanks, I needed that.", "Best study partner ever.", "Okay, back to work, both of us."],
  overpet: ["Okay, okay! That\u2019s enough tickling.", "Hey! My pages are getting crumpled."],
  wake: ["Oh! You\u2019re back.", "I wasn\u2019t sleeping. I was resting my pages."],
  lifted: ["Whoa! Where are we going?", "Wheee!", "Careful, my pages!"],
  backHome: ["Back to my spot.", "Home sweet timer."],
  placed: ["Ooh, nice spot.", "Thanks for the lift.", "I\u2019ll look around here."],
};

export const EVENTS: Record<BuddyEventType, { mood: BuddyMood; ms: number; lines: string[] }> = {
  welcome: { mood: "happy", ms: 2600, lines: ["Hi! Ready when you are.", "Good to see you. Let\u2019s make today count."] },
  "session-start": { mood: "focused", ms: 1800, lines: ["Let\u2019s do this. I\u2019ll keep quiet.", "Timer\u2019s on. Glasses on. Let\u2019s go."] },
  "session-done": { mood: "celebrate", ms: 3200, lines: ["Session done. Nice work!", "That\u2019s one more slot. Stretch a little."] },
  "goal-done": { mood: "celebrate", ms: 4200, lines: ["Today\u2019s goal: done! I\u2019m so proud of you.", "Goal complete. Go enjoy your evening."] },
  break: { mood: "happy", ms: 2600, lines: ["Break time. Look away from the screen for a bit.", "Five minutes. Water, then back to it."] },
  distracted: {
    mood: "angry",
    ms: 3400,
    lines: ["Hey! The timer\u2019s still running.", "Eyes back on the page, please.", "I saw that tab. Come back, we\u2019re so close."],
  },
  back: { mood: "happy", ms: 2200, lines: ["There you are. Let\u2019s finish this slot.", "Welcome back. Right where you left off."] },
  "missed-day": { mood: "sad", ms: 4200, lines: ["We missed yesterday. Today\u2019s a fresh page.", "It happens. Let\u2019s start a new streak today."] },
  behind: { mood: "cheer", ms: 3000, lines: ["One more session and we\u2019re back on plan. You\u2019ve got this."] },
  "revision-due": { mood: "curious", ms: 3000, lines: ["Psst. A topic is due for revision."] },
  streak: { mood: "cheer", ms: 3000, lines: ["Another day on the streak. Keep it going!"] },
  // Focus is running but the student is on another screen (see useAwayFocus). Lines come with real minutes.
  "away-focus": { mood: "focused", ms: 3200, lines: ["The timer\u2019s still running on Today."] },
  "away-break": { mood: "happy", ms: 3000, lines: ["Break time. Look away from the screen for a bit."] },
  "away-done": { mood: "celebrate", ms: 3600, lines: ["Session done. Open Today to log it."] },
};

export const FIDGETS: BuddyAction[] = ["look", "flap", "hop", "stretch", "spin", "wave", "scratch", "nod", "read", "think", "dance"];
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** Buddy with a life of his own: wanders, fidgets, naps, reacts and speaks. Fills its parent's width. */
export interface BuddyCompanionProps {
  /** The app's base mood; events and petting override it for a moment. */
  mood?: BuddyMood;
  event?: BuddyEvent | null;
  /** Say this now. Change sayId to repeat the same line. */
  say?: string;
  sayId?: string | number;
  /** Pixels. Default 88. */
  size?: number;
  /** Stage height in px. Default size + 72. Keep it at 160 or less on app screens. */
  height?: number;
  /** Walk around the stage. Default true. */
  roam?: boolean;
  startX?: number;
  /** Hide speech bubbles. */
  muted?: boolean;
  /** Minimum ms between unprompted lines. Default 45000. */
  chattiness?: number;
  /** Ms without input before he falls asleep. Default 60000. */
  idleTimeout?: number;
  onPet?: () => void;
  className?: string;
}

interface Reaction {
  mood: BuddyMood;
  ms: number;
  key: number;
}
interface Bubble {
  text: string;
  key: number;
}

export function BuddyCompanion({
  mood: baseMood = "idle",
  event,
  say: sayProp,
  sayId,
  size = 88,
  height,
  roam = true,
  startX = 24,
  muted,
  chattiness = 45000,
  idleTimeout = 60000,
  onPet,
  className,
}: BuddyCompanionProps) {
  const reduce = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const life = useRef({
    x: startX,
    target: null as number | null,
    dir: 1,
    lastLine: 0,
    lastInput: 0,
    clicks: [] as number[],
    grumpyUntil: 0,
    asleep: false,
    seq: 0,
    lastAct: null as BuddyAction | null,
  });
  const [x, setX] = useState(startX);
  const [dir, setDir] = useState(1);
  const [walking, setWalking] = useState(false);
  const [action, setAction] = useState<BuddyAction | null>(null);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [asleep, setAsleep] = useState(false);
  const [width, setWidth] = useState(0);

  const mood: BuddyMood = reaction ? reaction.mood : asleep ? "sleepy" : baseMood;
  const strict = mood === "focused" || baseMood === "focused";

  // Plain functions for event handlers; Effect Events wrap them for use inside effects and timers.
  function sayLine(text: string | undefined | null, force: boolean) {
    if (!text || muted) return;
    const now = Date.now();
    if (!force && now - life.current.lastLine < chattiness) return;
    life.current.lastLine = now;
    setBubble({ text, key: ++life.current.seq });
  }
  function startReaction(m: BuddyMood, ms: number, text?: string | null) {
    setReaction({ mood: m, ms, key: ++life.current.seq });
    setWalking(false);
    setAction(null);
    if (text) sayLine(text, true);
  }
  function wakeUp() {
    life.current.asleep = false;
    setAsleep(false);
  }
  const speak = useEffectEvent(sayLine);
  const react = useEffectEvent(startReaction);
  const wake = useEffectEvent(wakeUp);

  // Bubbles show for 2.6s plus 45ms per character; reactions for their own length.
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 2600 + bubble.text.length * 45);
    return () => clearTimeout(t);
  }, [bubble]);
  useEffect(() => {
    if (!reaction) return;
    const t = setTimeout(() => setReaction(null), reaction.ms);
    return () => clearTimeout(t);
  }, [reaction]);

  // Lines and events from the app. Deferred a tick so state never changes during the effect itself.
  useEffect(() => {
    if (!sayProp) return;
    const t = setTimeout(() => speak(sayProp, true), 0);
    return () => clearTimeout(t);
  }, [sayProp, sayId]);
  const eventId = event?.id;
  const eventType = event?.type;
  const eventSay = event?.say;
  useEffect(() => {
    const ev = eventType && EVENTS[eventType];
    if (!ev) return;
    const t = setTimeout(() => {
      wake();
      react(ev.mood, ev.ms, eventSay || pick(ev.lines));
    }, 0);
    return () => clearTimeout(t);
  }, [eventId, eventType, eventSay]);

  // The stage's width, for roaming.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Inactivity: sleepy after idleTimeout, wakes curious on the next input.
  useEffect(() => {
    life.current.lastInput = Date.now();
    const onInput = () => {
      life.current.lastInput = Date.now();
      if (life.current.asleep) {
        wake();
        react("curious", 1400, pick(LINES.wake));
      }
    };
    const iv = setInterval(() => {
      const s = life.current;
      if (!s.asleep && baseMood !== "focused" && Date.now() - s.lastInput > idleTimeout) {
        s.asleep = true;
        setAsleep(true);
        setWalking(false);
      }
    }, 1000);
    window.addEventListener("pointermove", onInput);
    window.addEventListener("keydown", onInput);
    return () => {
      clearInterval(iv);
      window.removeEventListener("pointermove", onInput);
      window.removeEventListener("keydown", onInput);
    };
  }, [baseMood, idleTimeout]);

  // The life loop: wander, fidget or rest. Paused while reacting, asleep, or under reduced motion.
  useEffect(() => {
    if (reduce) return;
    const s = life.current;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let raf = 0;
    // Never the same fidget twice in a row.
    const fidget = (from: BuddyAction[]) => {
      const a = pick(from.filter((x) => x !== life.current.lastAct));
      life.current.lastAct = a;
      setAction(a);
      setTimeout(() => setAction(null), actionMs(a));
    };
    const schedule = (ms: number) => {
      timer = setTimeout(step, ms);
    };
    function walk() {
      let last = performance.now();
      const speed = baseMood === "happy" || baseMood === "cheer" ? 62 : 42;
      const frame = (now: number) => {
        if (!alive) return;
        const dt = Math.min(64, now - last) / 1000;
        last = now;
        const s = life.current;
        if (s.target == null || s.asleep) {
          setWalking(false);
          return schedule(1200);
        }
        let nx = s.x + s.dir * speed * dt;
        if ((s.dir > 0 && nx >= s.target) || (s.dir < 0 && nx <= s.target)) {
          nx = s.target;
          s.target = null;
          s.x = nx;
          setX(nx);
          setWalking(false);
          return schedule(1800 + Math.random() * 3500);
        }
        s.x = nx;
        setX(nx);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    function step() {
      if (!alive) return;
      if (reaction || life.current.asleep) return schedule(1500);
      const r = Math.random();
      if (baseMood === "focused") {
        if (r < 0.35) fidget(STRICT_ACTIONS);
        return schedule(4000 + Math.random() * 4000);
      }
      if (roam && width > size * 1.6 && r < 0.45) {
        const s = life.current;
        const maxX = Math.max(0, width - size);
        let tgt = Math.round(Math.random() * maxX);
        if (Math.abs(tgt - s.x) < size * 0.6) tgt = s.x > maxX / 2 ? Math.round(maxX * 0.15) : Math.round(maxX * 0.85);
        s.target = tgt;
        s.dir = tgt > s.x ? 1 : -1;
        setDir(s.dir);
        setWalking(true);
        return walk();
      }
      if (r < 0.8) fidget(FIDGETS);
      else if (baseMood === "idle" || baseMood === "happy") speak(pick(LINES.idle), false);
      schedule(2500 + Math.random() * 4500);
    }
    schedule(1200 + Math.random() * 1500);
    return () => {
      alive = false;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      s.target = null;
    };
  }, [reduce, baseMood, width, reaction, roam, size]);

  function pet() {
    const s = life.current;
    const now = Date.now();
    if (now < s.grumpyUntil) return;
    s.clicks = s.clicks.filter((t) => now - t < 2000).concat(now);
    wakeUp();
    if (s.clicks.length >= 5) {
      s.clicks = [];
      s.grumpyUntil = now + 2200;
      startReaction("angry", 2200, pick(LINES.overpet));
    } else {
      startReaction("love", 1700, s.clicks.length === 1 ? pick(LINES.pet) : null);
    }
    onPet?.();
  }

  const bx = Math.max(0, Math.min(x, Math.max(0, width - size)));
  const bubbleLeft = Math.max(0, Math.min(bx + size / 2 - 110, Math.max(0, width - 220)));
  return (
    <div ref={stageRef} className={cx("bd-stage", className)} style={{ height: `${height ?? size + 72}px` }}>
      {bubble && (
        <div key={bubble.key} className="bd-bubble" style={{ left: `${bubbleLeft}px`, bottom: `${size + 6}px` }}>
          {bubble.text}
          <span className="bd-bubble-tail" style={{ left: `${Math.max(16, Math.min(204, bx + size / 2 - bubbleLeft))}px` }} />
        </div>
      )}
      <div className="sr-only" role="status" aria-live="polite">
        {bubble ? bubble.text : ""}
      </div>
      <button
        type="button"
        className="bd-pet"
        onClick={pet}
        aria-label="Pet Buddy"
        style={{ left: `${bx}px`, width: `${size}px`, height: `${size}px` }}
      >
        <Buddy
          mood={mood}
          size={size}
          action={action}
          walking={walking}
          strict={strict}
          flip={dir < 0}
          trackPointer={!walking && mood !== "sleepy"}
        />
      </button>
    </div>
  );
}
