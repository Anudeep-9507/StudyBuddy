import type { BuddyAction, BuddyMood } from "@/components/buddy/Buddy";

/** What Buddy does and says in the floating timer. The student is on another site by then, so he keeps it short:
 * a line has room for about 32 characters. */
export interface FloatBeat {
  mood: BuddyMood;
  /** How long the mood lasts before he settles. */
  ms: number;
  act?: BuddyAction;
  settle: BuddyMood;
  /** An act once he has settled. */
  then?: BuddyAction;
  /** Moves about now and then, for as long as this goes on. */
  fidgets?: boolean;
  lines: string[];
}

export const FLOAT_BEATS = {
  starting: { mood: "curious", ms: 1500, settle: "idle", lines: [] },
  focus: { mood: "focused", ms: 1500, act: "nod", settle: "focused", lines: ["I\u2019ll keep the time right here.", "I\u2019m on the clock. You study."] },
  /** Back from a break, and "Keep going" on a question. */
  back: { mood: "focused", ms: 1500, act: "nod", settle: "focused", lines: ["Right where you left off.", "Glasses on. Let\u2019s finish it."] },
  goOn: { mood: "focused", ms: 1500, act: "nod", settle: "focused", lines: [] },
  break: { mood: "happy", ms: 2600, settle: "happy", then: "stretch", fidgets: true, lines: ["Rest your eyes for a bit.", "Water first, then a stretch."] },
  over: { mood: "cheer", ms: 6000, settle: "happy", then: "wave", lines: ["Ready when you are.", "Rested? I kept our page."] },
  /** The plan ran out while StudyBuddy is on another screen than Today, so it still has to be saved. */
  done: { mood: "celebrate", ms: 3200, settle: "happy", then: "dance", lines: ["You read it to the last page!"] },
  logged: { mood: "celebrate", ms: 3200, settle: "happy", then: "dance", lines: ["That one\u2019s in the book!", "Another page filled. Stretch!"] },
  slip: { mood: "happy", ms: 1500, settle: "idle", lines: ["No worries, it\u2019s still planned."] },
  unfinished: { mood: "happy", ms: 1500, settle: "idle", lines: ["It still needs its full time."] },
  rested: { mood: "happy", ms: 2000, settle: "happy", then: "nod", lines: ["Fresh page. Ready when you are."] },
  ask: { mood: "curious", ms: 60_000, settle: "curious", lines: [] },
  error: { mood: "sad", ms: 3000, settle: "idle", lines: [] },
} satisfies Record<string, FloatBeat>;

export const BUDDY_BREAK_ACTS: BuddyAction[] = ["look", "stretch", "hop", "read", "wave", "dance"];
