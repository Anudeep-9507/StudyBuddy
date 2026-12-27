import type { BuddyAction } from "./Buddy";
import type { COPTER_LINES } from "./copter-lines";

type Lines = keyof typeof COPTER_LINES;

/** One way his head copter can let him down mid-flight, from the first bad sign to flying again (see BuddyRoamer). */
export interface Mishap {
  id: "drop" | "bounce" | "whirl" | "chute" | "dive" | "catch";
  /** Up in the air, before he falls: what it looks like, for how long, and what he says. */
  trouble: BuddyAction;
  troubleMs: number;
  troubleLines: Lines;
  /** On the way down. */
  fall: BuddyAction;
  fallLines: Lines;
  /** drop: straight down, faster and faster. circle: a corkscrew. sway: slowly, from side to side. */
  path: "drop" | "circle" | "sway";
  /** A cartoon beat in mid-air, looking down, before the fall. */
  hangMs: number;
  /** Needs at least this far to fall, in pixels, or there is nothing to see. */
  minDrop: number;
  /** Gets it going again this far into the fall (0 to 1) and flies on without landing. */
  catchAt?: number;
  /** From the landing to the test spin: what he does, what he says, and how often he says it. */
  after: [BuddyAction, Lines, number][];
}

const MEND: Mishap["after"] = [
  ["repair", "repair", 1],
  ["test", "test", 0.8],
];
const WRECKED: Mishap["after"] = [
  ["crash", "crash", 1],
  ["daze", "daze", 0.8],
  ["seek", "seek", 1],
  ["cry", "cry", 1],
  ["sniffle", "sniffle", 0.8],
  ...MEND,
];

export const MISHAPS: Mishap[] = [
  /* The copter coughs out and flies off without him: a hard landing and a proper cry. */
  { id: "drop", trouble: "sputter", troubleMs: 1800, troubleLines: "sputter", fall: "fall", fallLines: "falling", path: "drop", hangMs: 450, minDrop: 0, after: WRECKED },
  /* The same cough, but he lands on his spine like a rubber ball, and rather enjoys it. */
  {
    id: "bounce", trouble: "sputter", troubleMs: 1800, troubleLines: "sputter", fall: "fall", fallLines: "falling", path: "drop", hangMs: 450, minDrop: 0,
    after: [["bounce", "bounce", 1], ["giggle", "bounced", 1], ["seek", "seek", 1], ...MEND],
  },
  /* The blades jam, so he goes round instead of them, all the way down. */
  {
    id: "whirl", trouble: "whirl", troubleMs: 1500, troubleLines: "whirl", fall: "whirl", fallLines: "whirling", path: "circle", hangMs: 0, minDrop: 40,
    after: [["crash", "crash", 0.4], ["daze", "dizzy", 1], ["sniffle", "sniffle", 0.8], ["tinker", "unjam", 1], ["test", "test", 0.8]],
  },
  /* It wobbles itself loose, but he has a page for a parachute. The copter comes down a little later, on his head. */
  {
    id: "chute", trouble: "wobble", troubleMs: 2000, troubleLines: "wobble", fall: "chute", fallLines: "chute", path: "sway", hangMs: 0, minDrop: 110,
    after: [["land", "landed", 1], ["bonk", "bonk", 1], ["scratch", "bonked", 1], ...MEND],
  },
  /* It wobbles until it tips him over and flies him into the ground. He gets stuck on his head. */
  {
    id: "dive", trouble: "wobble", troubleMs: 2000, troubleLines: "wobble", fall: "dive", fallLines: "diving", path: "drop", hangMs: 350, minDrop: 60,
    after: [["stuck", "stuck", 1], ["daze", "daze", 0.8], ["cry", "cry", 1], ["sniffle", "sniffle", 0.8], ...MEND],
  },
  /* A near miss: he turns the blades by hand until they catch. */
  {
    id: "catch", trouble: "wobble", troubleMs: 2000, troubleLines: "wobble", fall: "crank", fallLines: "cranking", path: "drop", hangMs: 300, minDrop: 160, catchAt: 0.75,
    after: WRECKED,
  },
];

/** What goes wrong this time: anything there is room for, but never the same thing twice running. */
export function nextMishap(drop: number, last: Mishap["id"] | null, random: () => number = Math.random): Mishap {
  // What he lands on can be a little higher than he is. That is no room at all, not a reason to find nothing.
  const room = Math.max(0, drop);
  const options = MISHAPS.filter((m) => m.id !== last && room >= m.minDrop);
  return options[Math.floor(random() * options.length)];
}

/** How far to the side of a straight fall he is, in pixels, `t` ms into it and `k` (0 to 1) of the way down. */
export function sideways(path: Mishap["path"], t: number, k: number): number {
  if (path === "circle") return Math.sin((t / 620) * Math.PI * 2) * 26 * (1 - k);
  // In step with the swing of the "chute" act in buddy.css.
  if (path === "sway") return Math.sin((t / 1600) * Math.PI * 2) * 30 * (1 - k * k);
  return 0;
}
/** How far down he is (0 to 1), `k` of the time into the fall. */
export function downwards(path: Mishap["path"], k: number): number {
  return path === "sway" ? k : path === "circle" ? Math.pow(k, 1.4) : k * k;
}
/** How long falling `drop` pixels takes. */
export function fallMs(path: Mishap["path"], drop: number): number {
  const [per, lo, hi] = path === "sway" ? [9, 1600, 3600] : path === "circle" ? [4, 1000, 2000] : [2.2, 550, 1300];
  return Math.max(lo, Math.min(hi, Math.abs(drop) * per));
}
