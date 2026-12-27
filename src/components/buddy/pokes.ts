import type { PokeSound } from "@/lib/buddy-sounds";
import type { BuddyAction } from "./Buddy";

/** Where on him a poke lands, top to bottom. */
export type PokeZone = "pages" | "eyes" | "tummy" | "feet";

/** One way he answers a poke: a move with its own sound, and what he says with it. */
export interface Poke {
  act: BuddyAction & PokeSound;
  /** The spots that set it off more often. Without any, it can come from anywhere. */
  zones?: PokeZone[];
  lines: string[];
}

export const POKES: Poke[] = [
  { act: "giggle", zones: ["tummy", "feet"], lines: ["Hehe, that tickles!", "Not the spine! Hehe!", "Stop, I\u2019m ticklish there!", "Hehehe. Okay, one more."] },
  { act: "boop", zones: ["eyes", "tummy"], lines: ["Boop!", "Squish.", "Boing.", "I\u2019m a hardcover, you know. Mostly."] },
  { act: "sneeze", zones: ["pages"], lines: ["Ah\u2026 ah\u2026 ACHOO!", "Dusty pages\u2026 ah\u2026 ACHOO!", "You tickled my\u2026 my\u2026 ACHOO!"] },
  { act: "scratch", zones: ["pages"], lines: ["You messed up my pages.", "Hey, I just combed those.", "Left a bit. Ahh, that\u2019s the spot."] },
  { act: "read", zones: ["pages"], lines: ["You lost my page! Oh, here it is.", "Was that a bookmark?"] },
  { act: "peekaboo", zones: ["eyes"], lines: ["Where\u2019s Buddy? Peekaboo!", "You can\u2019t see me\u2026 boo!", "My eyes! Just kidding. Peekaboo!"] },
  { act: "hiccup", zones: ["tummy"], lines: ["Hic! Look what you did. Hic!", "Hic! Too many commas. Hic!", "Hic! Say boo, quick. Hic!"] },
  { act: "puff", zones: ["tummy"], lines: ["Don\u2019t pop me!", "Hold on\u2026 pfffft!", "I had a big chapter for lunch."] },
  { act: "hop", zones: ["feet"], lines: ["Hey, my toes!", "Watch the feet!", "Boing, boing!"] },
  { act: "dance", zones: ["feet"], lines: ["You found my dance button.", "Happy feet!", "Can\u2019t stop. Won\u2019t stop."] },
  { act: "dodge", zones: ["feet", "eyes"], lines: ["Missed me!", "Too slow!", "Ha! Ninja book.", "Nope! Over here!"] },
  { act: "pokeback", lines: ["Poke! Your turn.", "I can do that, too. Poke!", "Poke. Now we\u2019re even."] },
  { act: "juggle", lines: ["Watch this!", "I\u2019ve been practising.", "Three at once. No hands. Okay, two hands."] },
  { act: "lift", lines: ["Books are heavy. I train.", "One more rep\u2026 hnnng!", "Brain day and arm day."] },
  { act: "gift", lines: ["For you!", "Picked it from chapter three.", "Here. You\u2019ve earned a flower."] },
  { act: "spin", lines: ["Wheee! Again, again!", "Round and round I go!"] },
];

/** Buddy on screen from his sparks (0) to his feet (1). */
export const zoneOf = (down: number): PokeZone => (down < 0.4 ? "pages" : down < 0.64 ? "eyes" : down < 0.86 ? "tummy" : "feet");

/** How many of his last answers he won't give again yet. */
export const REMEMBERED = 5;

/** His answer to a poke: usually one that suits the spot, never one of the last few. Without a zone (a key press), any. */
export function nextPoke(zone: PokeZone | null, recent: BuddyAction[], random: () => number = Math.random): Poke {
  const fresh = POKES.filter((p) => !recent.includes(p.act));
  const here = fresh.filter((p) => zone && p.zones?.includes(zone));
  const list = here.length && random() < 0.6 ? here : fresh;
  return list[Math.floor(random() * list.length)];
}

export const POKE_LINES = {
  /** The first touch ever: he can be moved. */
  lift: ["Hehe! You can drag and drop me, too!"],
  /** Poked again before he is done with the last one. */
  quick: ["Hehe\u2026 stop\u2026 hehe!", "Okay, okay, okay!", "That\u2019s a lot of pokes!", "I\u2019m not a button!"],
  /** Out cold after too many. */
  faint: ["Goodbye, cruel desk\u2026", "Tell my chapters\u2026 I love them\u2026", "Poked\u2026 to pieces\u2026"],
  hide: ["Buddy isn\u2019t here. Leave a message.", "If I can\u2019t see you, you can\u2019t poke me."],
  startled: ["I\u2019m awake! I\u2019m awake!", "Huh? What? Is it exam day?", "I was reading with my eyes closed!"],
  flying: ["Not while I\u2019m flying!", "Hands off the pilot!", "Whoa, mind the blades!"],
  mending: ["Not now. It\u2019s been a day.", "Gentle, please. I just fell.", "Unless that\u2019s a screwdriver, no."],
  five: ["High five? Tap my hand!", "Up high! Tap to high five."],
  fived: ["Yes! Best team ever.", "Nice one! That had some snap.", "High five! Now let\u2019s go study."],
  unfived: ["Leaving me hanging? Okay\u2026", "I\u2019ll just high five myself.", "My arm got tired."],
  late: ["It\u2019s late. Sleep helps you remember, too.", "Still up? One yawn and I\u2019m closing the book.", "Shh. My pages are in bed."],
};

/** What he says when today's pokes reach a round number, else null. */
export function milestoneLine(count: number): string | null {
  if (count === 10) return "Ten pokes today. Not that I\u2019m counting.";
  if (count === 25) return "Poke number 25! We\u2019re really friends now.";
  if (count === 50) return "Fifty pokes! Is this on the exam?";
  if (count > 0 && count % 100 === 0) return `${count} pokes in a day! I should frame that.`;
  return null;
}

/** Late enough that he would rather see the student in bed. */
export const isLate = (hour: number) => hour >= 23 || hour < 4;

const LIFT_KEY = "sb-buddy-lift";
/** Nobody on this device has been told, or found out, that he can be dragged. */
export function liftUntold(): boolean {
  try {
    return window.localStorage.getItem(LIFT_KEY) === null;
  } catch {
    // Storage closed: better never than on every touch.
    return false;
  }
}
export function liftTold() {
  try {
    window.localStorage.setItem(LIFT_KEY, "1");
  } catch {
    // As above.
  }
}

const KEY = "sb-pokes";
/** Counts a poke and gives today's total on this device. */
export function countPoke(now = new Date()): number {
  const day = now.toDateString();
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { day?: string; count?: number } | null;
    const count = (saved?.day === day ? (saved.count ?? 0) : 0) + 1;
    window.localStorage.setItem(KEY, JSON.stringify({ day, count }));
    return count;
  } catch {
    // Storage closed or damaged: he just doesn't count.
    return 0;
  }
}
