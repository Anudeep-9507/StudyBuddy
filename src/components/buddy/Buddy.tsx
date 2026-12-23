"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { BuddyHands, type HandPose } from "./BuddyHands";
import { useReducedMotion } from "./useReducedMotion";

export type BuddyMood = "idle" | "happy" | "cheer" | "celebrate" | "focused" | "curious" | "sad" | "angry" | "sleepy" | "love";
export type BuddyAction = 
  | "look"
  | "flap"
  | "hop"
  | "stretch"
  | "spin"
  | "wave"
  | "scratch"
  | "nod"
  | "read"
  | "think"
  | "dance"
  | "adjust"
  | "inspect"
  | "leap"
  | "land"
  | "carried"
  | "worry"
  | "point"
  | "stir"
  | "startle"
  | "giggle"
  | "highfive"
  | "shake";

type Eyes = "open" | "happy" | "closed" | "focus" | "wide" | "peek";
type Mouth = "grin" | "smile" | "flat" | "frown" | "huff" | "o";

/* Face parts per mood. */
interface Face {
  eyes: Eyes;
  mouth: Mouth;
  brows?: Brows;
  glasses?: boolean;
  blush?: boolean;
  /** A second mouth that takes over near the end of an act (think, inspect). */
  lateMouth?: Mouth;
}
const FACE: Record<BuddyMood, Face> = {
  idle: { eyes: "open", mouth: "smile" },
  happy: { eyes: "happy", mouth: "grin" },
  cheer: { eyes: "happy", mouth: "grin" },
  celebrate: { eyes: "happy", mouth: "grin" },
  focused: { eyes: "focus", mouth: "flat", glasses: true },
  curious: { eyes: "wide", mouth: "o" },
  sad: { eyes: "open", mouth: "frown", brows: "sad" },
  angry: { eyes: "open", mouth: "huff", brows: "angry", blush: true },
  sleepy: { eyes: "closed", mouth: "o" },
  love: { eyes: "happy", mouth: "smile", blush: true },
};

const MOOD_WORD: Record<BuddyMood, string> = {
  idle: "relaxed",
  happy: "happy",
  cheer: "cheering you on",
  celebrate: "celebrating",
  focused: "reading quietly",
  curious: "curious",
  sad: "sad",
  angry: "grumpy",
  sleepy: "sleepy",
  love: "happy to be petted",
};

/* Hands come out only for these moods and fidgets; otherwise he has none. */
const MOOD_HANDS: Partial<Record<BuddyMood, HandPose>> = {
  happy: "wave",
  cheer: "cheer",
  celebrate: "celebrate",
  curious: "chin",
  sad: "clasp",
  angry: "fists",
  love: "cheeks",
};
/* Each fidget is a small act of its own: a body move (buddy.css), hands to match and a face to go with it. */
type Brows = "sad" | "angry" | "strict" | "quizzical" | "annoyed";
const ACTS: Record<BuddyAction, { ms: number; hands?: HandPose; eyes?: Eyes; mouth?: Mouth; brows?: Brows; glasses?: boolean; lateMouth?: Mouth }> = {
  look: { ms: 1900, hands: "visor", eyes: "wide", mouth: "o" },
  flap: { ms: 1700, hands: "wings", eyes: "happy", mouth: "grin" },
  hop: { ms: 1300, hands: "jump", eyes: "wide", mouth: "grin" },
  stretch: { ms: 2000, hands: "reach", eyes: "closed", mouth: "o" },
  spin: { ms: 1900, hands: "twirl", eyes: "happy", mouth: "grin" },
  wave: { ms: 1800, hands: "wave", eyes: "happy", mouth: "grin" },
  scratch: { ms: 1800, hands: "scratch", mouth: "flat", brows: "quizzical" },
  nod: { ms: 1500, eyes: "closed", mouth: "smile" },
  read: { ms: 1800, hands: "page", mouth: "smile" },
  think: { ms: 2300, hands: "tap", mouth: "flat", brows: "quizzical", lateMouth: "grin" },
  dance: { ms: 2000, hands: "sway", eyes: "happy", mouth: "smile" },
  adjust: { ms: 1300 },
  /* Specs on, leans over the thing under his feet, pokes it, and huffs: someone left it like this. */
  inspect: { ms: 3600, hands: "poke", eyes: "focus", mouth: "flat", brows: "annoyed", glasses: true, lateMouth: "huff" },
  /* Flying between two spots: a head copter, held on with both hands. */
  leap: { ms: 900, hands: "copter", eyes: "happy", mouth: "grin" },
  /* Picked up by the student: dangling, feet kicking. */
  carried: { ms: 600000, hands: "jump", eyes: "wide", mouth: "o" },
  /* Held for as long as something is going wrong: hands on his cheeks, or one of them showing what to press. */
  worry: { ms: 600000, hands: "cheeks", eyes: "wide", mouth: "frown", brows: "sad" },
  /* Meeting him (app/welcome/MeetBuddy.tsx): half awake with one eye open, a jolt out of sleep, ticklish. */
  stir: { ms: 1700, eyes: "peek", mouth: "flat" },
  startle: { ms: 1100, hands: "jump", eyes: "wide", mouth: "o", lateMouth: "grin" },
  giggle: { ms: 1100, hands: "cheeks", eyes: "happy", mouth: "grin" },
  /* Held until the student answers: a palm up for a high five, and a hand out to shake on it. */
  highfive: { ms: 600000, hands: "five", eyes: "open", mouth: "grin" },
  shake: { ms: 600000, hands: "deal", eyes: "happy", mouth: "smile" },
  point: { ms: 600000, hands: "point", eyes: "wide", mouth: "o", brows: "sad" },
  /* Touching down: a quick squash. */
  land: { ms: 420, eyes: "happy", mouth: "grin" },
};
/** How long a fidget runs. */
export const actionMs = (action: BuddyAction): number => ACTS[action].ms;
/** While strict his hands are busy with the pointer, so only these fit. */
export const STRICT_ACTIONS: BuddyAction[] = ["adjust", "look", "nod", "read"];
/* Being carried or flying back to his post also happens while strict; he keeps his specs and stick. */
const STRICT_MOVES: BuddyAction[] = [...STRICT_ACTIONS, "leap", "land", "carried"];
const PUT_ON_MS = 1700;
const HANDS_LEAVE_MS = 180;

const EYE_L: [number, number] = [54, 68];
const EYE_R: [number, number] = [80, 65];

function eye(kind: Eyes, at: [number, number], i: number, look: [number, number] | null): ReactNode {
  const t = `translate(${at[0] + (look ? look[0] : 0)} ${at[1] + (look ? look[1] : 0)})`;
  if (kind === "happy") return <path key={i} transform={t} d="M-6 2 Q0 -6 6 2" className="bd-stroke" />;
  if (kind === "peek") return eye(i ? "open" : "closed", at, i, look);
  if (kind === "closed") return <path key={i} transform={t} d="M-5 0 Q0 4 5 0" className="bd-stroke" />;
  if (kind === "focus")
    return (
      <g key={i} transform={t}>
        <g className="bd-scan">
          <ellipse cx={0} cy={1.5} rx={3.4} ry={2.6} className="bd-ink" />
        </g>
        <path d="M-5 -1.5 H5" className="bd-stroke bd-thin" />
      </g>
    );
  const ry = kind === "wide" ? (i ? 4.4 : 5.6) : 4.8;
  return (
    <g key={i} transform={t}>
      <g className="bd-lid">
        <ellipse cx={0} cy={0} rx={3.6} ry={ry} className="bd-ink" />
        <circle cx={1.2} cy={-1.8} r={1.1} className="bd-glint" />
      </g>
    </g>
  );
}

function mouth(kind: Mouth): ReactNode {
  const t = "translate(67 83)";
  switch (kind) {
    case "grin":
      return (
        <g transform={t}>
          <path d="M-9 -2 C-8 9 8 9 9 -3 C3 -1 -3 -1 -9 -2 Z" className="bd-ink" />
          <path d="M-4.5 5.2 C-2 2.5 3 2.4 5.2 4.6 C2.6 6.6 -1.8 6.8 -4.5 5.2 Z" className="bd-tongue" />
        </g>
      );
    case "smile":
      return <path transform={t} d="M-5 0 Q0 4.5 5 0" className="bd-stroke" />;
    case "flat":
      return <path transform={t} d="M-3.5 1 H3.5" className="bd-stroke" />;
    case "frown":
      return <path transform={t} d="M-5 3.5 Q0 -1 5 3.5" className="bd-stroke" />;
    case "huff":
      return <path transform={t} d="M-6 2 L-3 -0.5 L0 2 L3 -0.5 L6 2" className="bd-stroke" />;
    default:
      return <ellipse transform={t} cx={0} cy={1} rx={2.8} ry={3.4} className="bd-ink" />;
  }
}

function extras(mood: BuddyMood): ReactNode {
  switch (mood) {
    case "sad":
      return <path className="bd-tear" d="M50 76 C50 76 46.5 81 46.5 83.2 A3.5 3.5 0 0 0 53.5 83.2 C53.5 81 50 76 50 76 Z" />;
    case "angry":
      return (
        <g className="bd-steam">
          <path className="bd-puff bd-puff-1" d="M22 30 a5 5 0 0 1 9 -3 a4.5 4.5 0 0 1 6 5 a4 4 0 0 1 -3 7 h-10 a4.5 4.5 0 0 1 -2 -9 z" />
          <path className="bd-puff bd-puff-2" d="M10 44 a4 4 0 0 1 7 -2 a3.5 3.5 0 0 1 5 4 a3 3 0 0 1 -2 5.5 h-8 a3.5 3.5 0 0 1 -2 -7.5 z" />
        </g>
      );
    case "sleepy":
      return (
        <g className="bd-zzz">
          <text x={92} y={30} className="bd-z bd-z-1">z</text>
          <text x={100} y={20} className="bd-z bd-z-2">z</text>
          <text x={108} y={10} className="bd-z bd-z-3">Z</text>
        </g>
      );
    case "love":
      return (
        <g className="bd-hearts">
          <path className="bd-heart bd-heart-1" d="M20 34 c-3 -4 -9 -1 -6 4 l6 6 l6 -6 c3 -5 -3 -8 -6 -4 z" />
          <path className="bd-heart bd-heart-2" d="M106 40 c-2.4 -3.2 -7.2 -0.8 -4.8 3.2 l4.8 4.8 l4.8 -4.8 c2.4 -4 -2.4 -6.4 -4.8 -3.2 z" />
        </g>
      );
    case "celebrate":
      return (
        <g className="bd-burst">
          {[[14, 30], [26, 14], [60, 6], [96, 34], [110, 52], [8, 56]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 2 ? 3 : 4} className={`bd-confetti bd-confetti-${i % 3}`} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

/** Buddy, the mascot: the open book from the logo, with ten moods. */
export interface BuddyProps {
  mood?: BuddyMood;
  /** Pixels. Default 96. */
  size?: number;
  /** A one-shot fidget. */
  action?: BuddyAction | null;
  walking?: boolean;
  /** A focus timer is running: he puts his glasses on, then taps a pointer in his palm. */
  strict?: boolean;
  /** Face left. */
  flip?: boolean;
  /** Eyes follow the pointer. */
  trackPointer?: boolean;
  /** A fixed eye offset [x, y] in px, up to about 2.5. */
  look?: [number, number];
  className?: string;
}

export function Buddy({ mood: moodProp, size = 96, action, walking, strict = false, flip, trackPointer, look: fixedLook, className }: BuddyProps) {
  const mood: BuddyMood = moodProp && FACE[moodProp] ? moodProp : "idle";
  const reduce = useReducedMotion();
  // Strong moods have moves of their own; fidgets belong to the calm ones.
  const fits = strict ? mood === "focused" && STRICT_MOVES.includes(action ?? "hop") : mood === "idle" || mood === "happy";
  const act = action && !reduce && fits ? action : null;
  const face: Face = act && !strict ? { ...FACE[mood], ...ACTS[act] } : FACE[mood];
  const [blink, setBlink] = useState(false);
  const [pointerLook, setPointerLook] = useState<[number, number] | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const tracking = !!trackPointer && !reduce;

  // Turning strict starts with the glasses going on by hand. Already strict on first render: they're on.
  const [wasStrict, setWasStrict] = useState(strict);
  const [puttingOn, setPuttingOn] = useState(false);
  if (strict !== wasStrict) {
    setWasStrict(strict);
    setPuttingOn(strict);
  }
  useEffect(() => {
    if (!puttingOn) return;
    const t = setTimeout(() => setPuttingOn(false), PUT_ON_MS);
    return () => clearTimeout(t);
  }, [puttingOn]);

  // Old hands leave before new ones come out.
  const wanted: HandPose | null =
    strict && puttingOn && !reduce
      ? "specs"
      : strict
        ? act === "leap"
          ? "copterStick"
          : "stick"
        : ((act ? ACTS[act].hands : MOOD_HANDS[mood]) ?? null);
  const [shown, setShown] = useState<HandPose | null>(wanted);
  useEffect(() => {
    if (wanted === shown) return;
    const t = setTimeout(() => setShown(wanted), shown && !reduce ? HANDS_LEAVE_MS : 0);
    return () => clearTimeout(t);
  }, [wanted, shown, reduce]);
  const glasses = (face.glasses || strict) && (wanted !== "specs" || shown === "specs");
  const brows: Brows | undefined = face.brows ?? (strict && mood === "focused" ? "strict" : undefined);
  const inspecting = act === "inspect";

  // Random blinks every 2 to 6s, sometimes a double blink.
  useEffect(() => {
    if (reduce || face.eyes === "closed" || face.eyes === "happy") return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    const next = () =>
      later(() => {
        if (!alive) return;
        setBlink(true);
        later(() => {
          setBlink(false);
          if (Math.random() < 0.2) {
            later(() => {
              setBlink(true);
              later(() => setBlink(false), 110);
            }, 160);
          }
          next();
        }, 120);
      }, 2200 + Math.random() * 3800);
    next();
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      // His face can change mid-blink; without this his eyes would stay shut until the next one.
      setBlink(false);
    };
  }, [reduce, face.eyes]);

  // Eyes follow the pointer.
  useEffect(() => {
    if (!tracking) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    const onMove = (e: PointerEvent) => {
      last = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = ref.current;
        if (!el || !last) return;
        const r = el.getBoundingClientRect();
        const dx = last.clientX - (r.left + r.width / 2);
        const dy = last.clientY - (r.top + r.height * 0.55);
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const k = Math.min(1, d / 220);
        setPointerLook([((flip ? -1 : 1) * dx) / d * 2.6 * k, (dy / d) * 2.2 * k]);
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [tracking, flip]);

  const eyesLook = fixedLook ?? (tracking ? pointerLook : null);
  const cls = cx(
    "bd",
    `bd-${mood}`,
    !reduce && "bd-anim",
    act && `bd-act-${act}`,
    walking && !reduce && "is-walking",
    strict && "is-strict",
    className,
  );

  return (
    <svg
      ref={ref}
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Buddy, ${strict && mood === "focused" ? "keeping watch in his glasses" : MOOD_WORD[mood]}`}
      style={flip ? { transform: "scaleX(-1)" } : undefined}
    >
      <ellipse className="bd-shadow" cx={63} cy={114} rx={30} ry={4} />
      <g className="bd-feet">
        <ellipse className="bd-foot bd-foot-l" cx={52} cy={110} rx={7} ry={4.5} />
        <ellipse className="bd-foot bd-foot-r" cx={76} cy={110} rx={7} ry={4.5} />
      </g>
      <g className="bd-float">
        <g className="bd-sparks">
          <path className="bd-spark bd-spark-1" d="M97 17 L99.5 8" />
          <path className="bd-spark bd-spark-2" d="M104 22 L112 14" />
          <path className="bd-spark bd-spark-3" d="M107 30 L117 28" />
        </g>
        <g className="bd-body">
          <path className="bd-back" d="M30 41 C23 43 19 47 20 54 L27 98 C28 104 32 107 38 106 C46 105 54 106 62 109 L36 48 Z" />
          <g className="bd-pages">
            <path className="bd-page" d="M31 48 C30 36 35 30 43 30 C53 30 61 35 66 45 C71 35 80 27 91 26 C98 26 100 30 100 36 L100 48 Z" />
            {act === "read" && <path className="bd-page bd-leaf" d="M66 48 L66 45 C71 35 80 27 91 26 C98 26 100 30 100 36 L100 48 Z" />}
          </g>
          <path
            className="bd-cover"
            d="M28 50 C27 44 31 41 38 41 C50 41 59 45 66 51 C73 45 84 40 95 40 C101 40 104 43 104 49 L107 93 C107 99 103 102 97 102 C86 103 77 105 70 110 C68 111.5 65.5 111.5 63.5 110 C56 105 46 103 36 104 C31 104 28 101 28 96 Z"
          />
          <g className="bd-face">
            <g className={cx("bd-eyes", blink && "is-blink")}>
              {eye(face.eyes, EYE_L, 0, eyesLook)}
              {eye(face.eyes, EYE_R, 1, eyesLook)}
            </g>
            {brows === "sad" && (
              <g>
                <path className="bd-stroke bd-thin" d="M48 59 L58 56" />
                <path className="bd-stroke bd-thin" d="M76 54 L86 56" />
              </g>
            )}
            {brows === "strict" && (
              <g>
                <path className="bd-stroke bd-thin" d="M46.5 57 L58 59.5" />
                <path className="bd-stroke bd-thin" d="M75 57 L87 52.5" />
              </g>
            )}
            {brows === "quizzical" && (
              <g>
                <path className="bd-stroke bd-thin" d="M48 59.5 L58 59" />
                <path className="bd-stroke bd-thin bd-brow-up" d="M75 54 Q81 49 87 52" />
              </g>
            )}
            {brows === "annoyed" && (
              <g>
                <path className="bd-stroke bd-thin" d="M47 58.5 L58 61" />
                <path className="bd-stroke bd-thin" d="M75 60 L86 56.5" />
              </g>
            )}
            {brows === "angry" && (
              <g>
                <path className="bd-stroke bd-thin" d="M48 56 L59 60" />
                <path className="bd-stroke bd-thin" d="M75 58 L86 53" />
              </g>
            )}
            {glasses && (
              <g className={cx("bd-glasses", (wanted === "specs" || inspecting) && "is-going-on")}>
                <circle cx={EYE_L[0]} cy={EYE_L[1] + 1} r={7.5} />
                <circle cx={EYE_R[0]} cy={EYE_R[1] + 1} r={7.5} />
                <path d="M61.5 68 Q67 64.5 72.5 66" />
              </g>
            )}
            {face.blush && (
              <g className="bd-blush">
                <ellipse cx={45} cy={79} rx={4.5} ry={2.6} />
                <ellipse cx={89} cy={75} rx={4.5} ry={2.6} />
              </g>
            )}
            <g className="bd-mouth">{mouth(face.mouth)}</g>
            {face.lateMouth && <g className="bd-mouth-late">{mouth(face.lateMouth)}</g>}
          </g>
        </g>
        {extras(mood)}
        {act === "leap" && (
          <g className="bd-copter">
            <path className="bd-copter-stem" d="M66 45 V19" />
            <circle className="bd-copter-hub" cx={66} cy={18} r={3.2} />
            <g className="bd-copter-blades">
              <path className="bd-copter-blade" d="M66 16.5 C56 13.5 42 13.6 36 16 C42 18.6 56 18.8 66 16.5 Z" />
              <path className="bd-copter-blade" d="M66 16.5 C76 13.5 90 13.6 96 16 C90 18.6 76 18.8 66 16.5 Z" />
            </g>
          </g>
        )}
        {shown && <BuddyHands pose={shown} leaving={wanted !== shown} />}
      </g>
    </svg>
  );
}
