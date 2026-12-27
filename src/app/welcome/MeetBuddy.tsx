"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { actionMs, Button, Buddy, Icon, type BuddyAction, type BuddyMood, type IconName } from "@/components/ui";
import {
  playBuzz,
  playClap,
  playCopter,
  playFinish,
  playGasp,
  playGiggle,
  playMumble,
  playPaper,
  playPop,
  playRise,
  playSip,
  playSnore,
  playStep,
  playTap,
  playTick,
  playVoice,
} from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";
import { Confetti } from "@/components/buddy/Confetti";
import { liftBuddy, spotOf } from "@/components/buddy/flight";
import type { Cue } from "./lines";
import { PointHand } from "./PointHand";
import { WelcomeTop } from "./WelcomeTop";

type Scene = "asleep" | "hello" | "fly" | "likes" | "focus" | "deal";
const SCENES: Scene[] = ["asleep", "hello", "fly", "likes", "focus", "deal"];

/** How long he holds a mood before he settles again. */
const MOOD_MS = 2400;
const FOCUS_SECONDS = 5;
/** One click, and the shake runs its course while the button fills. */
const SHAKE_MS = 1100;
const SHAKE_STEP_MS = 90;
/** One hop on his head copter. */
const FLY_MS = 950;
/** Dropped somewhere, he flies home on a copter that coughs, then fixes it. */
const HOME_MS = 1800;
const FIX_MS = 3200;
/** How far a press has to move before it is a pick-up rather than a tap. */
const PICK_PX = 8;

/** Three goes to wake him: he stirs, bargains, and then sees who it is. */
const WAKING: { cue: Cue; next: string }[] = [
  { cue: { say: "Mmf\u2026 five more pages.", action: "stir" }, next: "Try again" },
  { cue: { say: "I\u2019m up. I\u2019m up\u2026 zzz.", action: "stretch" }, next: "One more time" },
  { cue: { say: "Oh! It\u2019s you! You\u2019re here!", action: "startle" }, next: "" },
];

/** What he does for them, each a place to fly him to. */
const JOBS: { id: string; label: string; icon: IconName; does: string; say: string }[] = [
  { id: "plan", label: "Planning", icon: "calendar", does: "Lines up your day", say: "I line up your day, slot by slot." },
  { id: "focus", label: "Focus", icon: "timer", does: "Keeps the time", say: "I keep the time while you study." },
  { id: "revise", label: "Revision", icon: "repeat", does: "Brings topics back", say: "I bring topics back before they fade." },
];

/** What he loves and what he can't stand, found out by handing it to him. */
const THINGS: { id: string; label: string; icon: IconName; loves: boolean; cue: Cue; sound: () => void }[] = [
  { id: "tick", label: "A finished topic", icon: "circle-check", loves: true, cue: { say: "A tick! Best feeling in the world.", mood: "celebrate" }, sound: () => playStep(5) },
  { id: "phone", label: "A buzzing phone", icon: "phone", loves: false, cue: { say: "Not during focus! Face down, please.", mood: "angry" }, sound: playBuzz },
  { id: "break", label: "A proper break", icon: "coffee", loves: true, cue: { say: "Ahh. Breaks are part of the work.", mood: "love" }, sound: playSip },
  { id: "corner", label: "A folded page", icon: "folded-page", loves: false, cue: { say: "Ouch, my corners! Use a bookmark.", mood: "sad" }, sound: playPaper },
];

/** Picked up, flown home, and the copter he loves gets a quick fix. */
const CARRIED: Cue = { say: "Whoa! Where are we going?", mood: "happy" };
const HOMING: Cue = { say: "Copter, don\u2019t fail me now!", mood: "happy" };
const FIXING: Cue = { say: "I love this old copter. It just needs a tiny fix.", action: "tinker" };
const FIXED: Cue = { say: "Good as new! Drop me anywhere, I always fly back.", mood: "love" };

/** Touched after the three spots: this is how they learn that he can be moved, here and in the app. */
const DRAG_ME: Cue = { say: "Hehe! You can drag and drop me, too!", action: "land" };
/** Left alone for this long after saying it, the button takes its turn. */
const DRAG_WAIT_MS = 5000;

/** Petting him between things. */
const TICKLED = ["Hehe, that tickles!", "Careful, I\u2019m ticklish on page 12.", "Okay, you\u2019re my favourite."];

/** How he waits in each scene until something happens. */
const REST: Record<Scene, Cue> = {
  asleep: { say: "", mood: "sleepy" },
  hello: { say: "I\u2019m Buddy! Quick, high five!", mood: "happy", action: "highfive" },
  fly: { say: "Copter\u2019s ready! Where to?", mood: "happy" },
  likes: { say: "Go on, hand me something.", mood: "idle" },
  focus: { say: "Want to see my serious face?", mood: "idle" },
  deal: { say: "Partners?", mood: "happy", action: "shake" },
};

/**
 * Before any question, the person meets Buddy: wake him, high five him, fly him to the three things he does, find out what he loves and can't stand, focus
 * with him for five seconds, and shake on it. Each scene has one thing to do and he answers it. Nothing is saved.
 */
export function MeetBuddy({ onDone }: { onDone: (met: boolean) => void }) {
  const [at, setAt] = useState(0);
  const scene = SCENES[at];
  /** What he is saying and doing; `key` restarts the bubble when he says something new. */
  const [cue, setCue] = useState<Cue & { key: number }>({ ...REST.asleep, key: 0 });
  /** The cue's mood and act have run out, though the words stay. */
  const [settled, setSettled] = useState(true);
  const [pokes, setPokes] = useState(0);
  const [slapped, setSlapped] = useState(false);
  /** Which job he is standing on, and whether he is in the air: on his way there, or looping for fun. */
  const [spot, setSpot] = useState(1);
  const [air, setAir] = useState<"in" | "hop" | "loop" | null>(null);
  const [visited, setVisited] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [handed, setHanded] = useState<{ icon: IconName; key: number } | null>(null);
  /** Seconds left of the first focus: null before it, 0 after. */
  const [left, setLeft] = useState<number | null>(null);
  const [grip, setGrip] = useState(0);
  const [shaken, setShaken] = useState(false);
  const [pets, setPets] = useState(0);
  const [burst, setBurst] = useState(0);
  /** Where they are holding him, from his spot; then on his way home, then fixing his copter. */
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null);
  const [homing, setHoming] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [drops, setDrops] = useState(0);
  /** The mitten has pointed at him. Once is enough: it never comes back in this scene. */
  const [pointed, setPointed] = useState(false);
  const [touched, setTouched] = useState(false);
  /** They have seen what he does here, so the ring moves on to the button. */
  const [free, setFree] = useState(false);
  const grab = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** A pick-up ends in a click on him too; that one isn't a tap. */
  const justDropped = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shaking = useRef<ReturnType<typeof setInterval>>(undefined);
  const stage = useRef<HTMLElement>(null);

  const focusing = scene === "focus" && left !== null && left > 0;
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      clearTimeout(settle.current);
      clearInterval(shaking.current);
    };
  }, []);

  // He snores until he is woken.
  useEffect(() => {
    if (scene !== "asleep" || pokes) return;
    const first = setTimeout(playSnore, 500);
    const again = setInterval(playSnore, 3400);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [scene, pokes]);

  const focused = left === 0;
  // The button to press next is always the one in focus, so Enter plays the whole thing.
  useEffect(() => {
    stage.current?.querySelector<HTMLElement>("[data-primary]")?.focus({ preventScroll: true });
  }, [scene, focused]);

  const act = (c: Cue, voice = true, ms = c.action ? Math.min(actionMs(c.action), MOOD_MS) : MOOD_MS) => {
    clearTimeout(settle.current);
    setCue((old) => ({ ...c, key: old.key + 1 }));
    setSettled(false);
    if (voice) playVoice(c.say, c.mood ?? "happy");
    settle.current = setTimeout(() => setSettled(true), ms);
  };

  const takeOff = (how: "in" | "hop" | "loop", landed: () => void) => {
    setAir(how);
    playCopter(FLY_MS / 1000);
    later(() => {
      setAir(null);
      landed();
    }, FLY_MS);
  };
  const toured = visited.length === JOBS.length;
  const flyTo = (i: number) => {
    if (air) return;
    if (toured) setPointed(true);
    const job = JOBS[i];
    const landed = () => {
      playStep(i + 2);
      setBurst((b) => b + 1);
      setVisited((v) => (v.includes(job.id) ? v : [...v, job.id]));
      act({ say: job.say, action: "land" });
    };
    // Already standing there: a hop on the spot is a loop.
    takeOff(i === spot && visited.length ? "loop" : "hop", landed);
    setSpot(i);
  };

  const go = (to: number) => {
    const next = SCENES[to];
    setAt(to);
    setHanded(null);
    // Whatever the last scene still had coming.
    timers.current.forEach(clearTimeout);
    timers.current.length = 0;
    setAir(null);
    grab.current = null;
    setHeld(null);
    setHoming(false);
    setFixing(false);
    playStep(to);
    clearTimeout(settle.current);
    setSettled(true);
    setCue((old) => ({ ...REST[next], key: old.key + 1 }));
    if (next === "fly") {
      setSpot(1);
      takeOff("in", () => act({ ...REST.fly, action: "land" }));
    } else playVoice(REST[next].say, "happy", 0.3);
  };

  const wake = () => {
    if (pokes >= WAKING.length) return;
    const { cue: c } = WAKING[pokes];
    setPokes(pokes + 1);
    if (pokes === 0) playMumble();
    else if (pokes === 1) playVoice(c.say, "sleepy", 0);
    else {
      playGasp();
      setBurst((b) => b + 1);
      later(() => go(1), 1900);
    }
    act(c, false);
  };

  const slap = () => {
    playClap();
    setSlapped(true);
    setBurst((b) => b + 1);
    act({ say: "Ooh, good one! We\u2019re a team already.", mood: "celebrate" });
  };

  const hand = (id: string) => {
    const t = THINGS.find((x) => x.id === id)!;
    playPop();
    setHanded((h) => ({ icon: t.icon, key: (h?.key ?? 0) + 1 }));
    const all = found.includes(id) ? found : [...found, id];
    setFound(all);
    later(() => {
      t.sound();
      if (t.loves) setBurst((b) => b + 1);
      act(t.cue);
    }, 320);
  };

  const focus = () => {
    setLeft(FOCUS_SECONDS);
    act({ say: "Specs on. Eyes on the page.", mood: "focused" });
    for (let s = 1; s <= FOCUS_SECONDS; s++) {
      later(() => {
        setLeft(FOCUS_SECONDS - s);
        if (s < FOCUS_SECONDS) return playTick();
        playFinish();
        setBurst((b) => b + 1);
        act({ say: "We did it! Our first focus together.", mood: "celebrate" });
      }, s * 1000);
    }
  };

  const shake = () => {
    if (shaken) return;
    clearInterval(shaking.current);
    setGrip(1);
    setShaken(true);
    playFinish();
    act({ say: "Deal! Now, where\u2019s my pencil?", mood: "celebrate" });
    later(() => finish(true), 2100);
  };
  const startShake = () => {
    if (shaken || grip > 0) return;
    let k = 0;
    clearInterval(shaking.current);
    shaking.current = setInterval(() => {
      k += SHAKE_STEP_MS / SHAKE_MS;
      setGrip(Math.min(k, 1));
      if (k >= 1) shake();
      else playRise(k);
    }, SHAKE_STEP_MS);
    setGrip(0.02);
    act({ say: "Up, down, up, down!", mood: "happy", action: "shake" });
  };
  /* In the copter scene they can pick him up and drop him anywhere; he flies home and fixes his copter. */
  const busyMoving = air !== null || homing || fixing;
  const pick = (e: PointerEvent<HTMLButtonElement>) => {
    if (scene !== "fly" || busyMoving || e.button !== 0) return;
    grab.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const carry = (e: PointerEvent<HTMLButtonElement>) => {
    const g = grab.current;
    if (!g) return;
    const x = e.clientX - g.x;
    const y = e.clientY - g.y;
    if (!g.moved) {
      if (Math.hypot(x, y) < PICK_PX) return;
      g.moved = true;
      setPointed(true);
      playPop();
      act(CARRIED, true, 60000);
    }
    setHeld({ x, y });
  };
  const drop = () => {
    const g = grab.current;
    grab.current = null;
    if (!g?.moved) return;
    justDropped.current = true;
    setHoming(true);
    playCopter(HOME_MS / 1000);
    act(HOMING, true, 60000);
    // One frame held where they let go, so the flight home is drawn.
    later(() => setHeld(null), 30);
    later(() => {
      setHoming(false);
      setFixing(true);
      playStep(4);
      act(FIXING, true, FIX_MS);
      later(playTap, 900);
      later(playTap, 1500);
      later(playTap, 2100);
    }, HOME_MS);
    later(() => {
      setFixing(false);
      setDrops((d) => d + 1);
      setBurst((b) => b + 1);
      playFinish();
      act(FIXED);
    }, HOME_MS + FIX_MS);
  };

  /** Touching him does the scene's own thing first; after that it tickles. */
  const touch = () => {
    if (justDropped.current) {
      justDropped.current = false;
      return;
    }
    if (scene === "asleep") return wake();
    if (scene === "hello" && !slapped) return slap();
    if (focusing) return act({ say: "Shh. We\u2019re focusing.", mood: "focused" });
    if (scene === "fly") {
      if (busyMoving) return;
      const tell = toured && !touched && !drops;
      if (tell) {
        setPointed(true);
        setTouched(true);
      }
      takeOff("loop", () => {
        act(tell ? DRAG_ME : { say: "Wheee! Again, again!", action: "land" });
        if (tell) later(() => setFree(true), DRAG_WAIT_MS);
      });
      return;
    }
    if (scene === "deal") return startShake();
    playGiggle();
    act({ say: TICKLED[pets % TICKLED.length], action: "giggle" }, false);
    setPets(pets + 1);
  };

  /* ---------- Drawing ---------- */

  const night = scene === "asleep" && pokes < WAKING.length;
  /* Once he is awake he stays awake: no dozing off again while the hello comes up. */
  const awake = scene === "asleep" && pokes >= WAKING.length;
  const answered = (scene === "hello" && slapped) || shaken || awake;
  const rest: Cue = answered ? { say: "", mood: "happy" } : REST[scene];
  const flying = air !== null;
  const mood: BuddyMood = held || homing || fixing ? (cue.mood ?? "happy") : flying ? "happy" : focusing ? "focused" : settled ? (rest.mood ?? "idle") : (cue.mood ?? "idle");
  const action: BuddyAction | null = held ? "carried" : homing ? "sputter" : fixing ? "tinker" : flying ? "leap" : focusing ? null : settled ? (rest.action ?? null) : (cue.action ?? null);
  const all = found.length === THINGS.length;
  /** After the three spots the mitten points at him, one time. */
  const pointNow = scene === "fly" && toured && !pointed && !busyMoving && !held;
  const flown = drops > 0 || free;
  /** The card to try next, which wears the ring until it is the button's turn. */
  const nextJob = JOBS.find((j) => !visited.includes(j.id))?.id;
  const nextThing = THINGS.find((t) => !found.includes(t.id))?.id;

  const words: Record<Scene, { title: string; text: string }> = {
    asleep: { title: "Shh. Somebody dozed off", text: "A book fell asleep while waiting for you." },
    hello: { title: "Meet Buddy", text: "Part book, part best friend. He\u2019s awake now, and very pleased it\u2019s you." },
    fly: drops
      ? { title: "That\u2019s his whole job", text: "He handles these, so you can just learn. And he always comes back." }
      : touched
      ? { title: "Now pick him up", text: "Drag Buddy anywhere and let go. He flies right back." }
      : toured
      ? { title: "Now touch Buddy", text: "Tap him any time in the app. He always has something to say." }
      : { title: "Fly him to work", text: "Pick a spot. Buddy has his own copter." },
    likes: all
      ? { title: "Now you know all his secrets", text: "Keep him happy and he\u2019ll keep you going." }
      : { title: "What makes Buddy tick?", text: "Hand him something and see what he does." },
    focus:
      left === 0
        ? { title: "First focus, done!", text: "Real ones count toward your goal. He keeps the time and brings topics back for revision." }
        : { title: "Buddy, the focus guard", text: "Playful all day, serious when it counts. Try five seconds with him." },
    deal: { title: "Shake on it?", text: "You show up. Buddy has your back, on good days and slow ones." },
  };

  /** He flies from here to his sketchpad, taking the dark away with him if he was still asleep. */
  const finish = (met: boolean) => {
    const buddy = stage.current?.querySelector(".mb-buddy .bd");
    if (buddy) liftBuddy(spotOf(buddy), night ? { night } : undefined);
    onDone(met);
  };

  return (
    <>
      <WelcomeTop night={night}>
        <button type="button" className="ob-skip" onClick={() => finish(false)}>
          Skip intro
        </button>
      </WelcomeTop>
      <main id="main" ref={stage} className={cx("mb", `is-${scene}`, night && "is-night", focusing && "is-focusing", grip > 0 && !shaken && "is-shaking")}>
        {shaken && <Confetti />}
        {scene === "fly" && <span className="mb-sky" aria-hidden="true"><i /><i /><i /></span>}
        <div className="mb-stage" style={{ "--spot": scene === "fly" ? spot - 1 : 0 } as CSSProperties}>
          <p key={cue.key} className="ob-bubble mb-bubble" data-empty={!cue.say || flying} aria-live="polite">
            {cue.say || "\u00a0"}
          </p>
          <div
            className={cx("mb-figure", held && "is-held", homing && "is-homing")}
            style={held ? ({ transform: `translate(${held.x}px, ${held.y}px)` } as CSSProperties) : undefined}
          >
            <span className="mb-glow" aria-hidden="true" />
            {scene === "focus" && left !== null && (
              <svg className="mb-ring" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="47" />
                <circle cx="50" cy="50" r="47" pathLength="1" className="mb-ring-fill" style={{ strokeDashoffset: left / FOCUS_SECONDS }} />
              </svg>
            )}
            <button
              type="button"
              className={cx("mb-buddy", scene === "hello" && !slapped && "is-asking", air && `is-air-${air}`, scene === "fly" && "is-grabbable")}
              aria-label={scene === "asleep" ? "Poke Buddy" : scene === "hello" && !slapped ? "High five Buddy" : scene === "deal" ? "Shake hands with Buddy" : scene === "fly" ? "Loop the loop with Buddy, or drag him anywhere" : "Tickle Buddy"}
              onClick={touch}
              onPointerDown={pick}
              onPointerMove={carry}
              onPointerUp={drop}
              onPointerCancel={drop}
            >
              <Buddy mood={mood} action={action} strict={focusing} trackPointer={!night && !focusing && !held} size={240} />
            </button>
            {pointNow && (
              <PointHand
                className="mb-point-buddy"
                onDone={() => {
                  setPointed(true);
                  setFree(true);
                }}
              />
            )}
            {burst > 0 && (
              <span key={`burst-${burst}`} className="mb-burst" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <i key={i} style={{ "--a": `${i * 30}deg` } as CSSProperties} />
                ))}
              </span>
            )}
            {handed && (
              <span key={`handed-${handed.key}`} className="mb-handed" aria-hidden="true">
                <Icon name={handed.icon} size={28} />
              </span>
            )}
          </div>
        </div>

        <div key={scene} className="mb-words">
          <h1 className="ob-title">{words[scene].title}</h1>
          <p className="ob-lead">{words[scene].text}</p>
        </div>

        {scene === "fly" && (
          <div className="mb-things mb-jobs" role="group" aria-label="Places to fly Buddy to">
            {JOBS.map((j, i) => {
              const seen = visited.includes(j.id);
              return (
                <button key={j.id} type="button" className={cx("mb-thing", seen ? "is-seen" : !busyMoving && j.id === nextJob && "sb-next")} onClick={() => flyTo(i)}>
                  {!seen && !busyMoving && j.id === nextJob && <PointHand />}
                  <Icon name={j.icon} size={24} />
                  <span>{j.label}</span>
                  <small>{seen ? j.does : "Fly here"}</small>
                </button>
              );
            })}
          </div>
        )}

        {scene === "likes" && (
          <div className="mb-things" role="group" aria-label="Things to hand to Buddy">
            {THINGS.map((t) => {
              const known = found.includes(t.id);
              return (
                <button key={t.id} type="button" className={cx("mb-thing", known ? (t.loves ? "is-loved" : "is-hated") : t.id === nextThing && "sb-next")} onClick={() => hand(t.id)}>
                  {!known && t.id === nextThing && <PointHand />}
                  <Icon name={t.icon} size={24} />
                  <span>{t.label}</span>
                  <small>{known ? (t.loves ? "Loves it" : "Can\u2019t stand it") : "?"}</small>
                </button>
              );
            })}
          </div>
        )}

        <div className="mb-actions">
          {scene === "asleep" && (
            <Button data-primary className="ob-next sb-next" disabled={pokes >= WAKING.length} onClick={wake}>
              {pokes ? WAKING[Math.min(pokes, WAKING.length) - 1].next || "He\u2019s up!" : "Wake him up"}
            </Button>
          )}
          {scene === "hello" && (
            <Button data-primary className="ob-next sb-next" onClick={slapped ? () => go(2) : slap}>
              {slapped ? "See what he does" : "High five!"}
            </Button>
          )}
          {scene === "fly" && (
            <Button data-primary variant={flown ? "primary" : "soft"} className={cx("ob-next", flown && "sb-next")} onClick={() => go(3)}>
              {flown ? "Get to know him" : toured ? "Next" : visited.length ? `Next (${visited.length} of ${JOBS.length} visited)` : "Next"}
            </Button>
          )}
          {scene === "likes" && (
            <Button data-primary variant={all ? "primary" : "soft"} className={cx("ob-next", all && "sb-next")} onClick={() => go(4)}>
              {all ? "What else can he do?" : found.length ? `Next (${found.length} of ${THINGS.length} found)` : "Next"}
            </Button>
          )}
          {scene === "focus" && (
            <Button data-primary className="ob-next sb-next" disabled={focusing} onClick={left === 0 ? () => go(5) : focus}>
              {left === 0 ? "Next" : focusing ? `${left}\u2026` : "Focus for 5 seconds"}
            </Button>
          )}
          {scene === "deal" && (
            <button
              type="button"
              data-primary
              className={cx("sb-btn sb-btn-primary sb-btn-md ob-next mb-shake", !grip && "sb-next")}
              style={{ "--grip": grip } as CSSProperties}
              onClick={startShake}
            >
              <span>{shaken ? "It\u2019s a deal!" : grip ? "Shaking\u2026" : "Shake hands"}</span>
            </button>
          )}
          <div className="mb-dots" role="img" aria-label={`Part ${at + 1} of ${SCENES.length}`}>
            {SCENES.map((s, i) => (
              <i key={s} className={i < at ? "is-done" : i === at ? "is-now" : undefined} />
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
