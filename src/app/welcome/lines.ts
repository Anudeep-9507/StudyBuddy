import type { BuddyAction, BuddyMood } from "@/components/ui";
import type { AimKind } from "@/lib/onboarding/plan";
import { GOAL_PICK_LINES } from "@/lib/study-loop/streak-moments";

/** What Buddy says and does about something the person just did. */
export interface Cue {
  say: string;
  mood?: BuddyMood;
  action?: BuddyAction;
  /** What is on the flag, when he plants one. */
  flag?: string;
}

export type StepId = "name" | "aim" | "target" | "subjects" | "now" | "goal" | "streak" | "streakGoal" | "ready";

/** How he opens each step. */
export const OPENERS: Record<StepId, (name: string) => Cue> = {
  name: () => ({ say: "Hi, I\u2019m Buddy! I\u2019ll take the notes. You do the dreaming.", action: "wave" }),
  aim: (name) => ({ say: `Great to meet you, ${name}! So, what are we chasing?`, mood: "cheer" }),
  target: () => ({ say: "Say it out loud. Goals get real on paper.", action: "nod" }),
  subjects: () => ({ say: "Every big thing starts with one small first page.", action: "think" }),
  now: () => ({ say: "Be honest. I only need a starting line.", action: "look" }),
  goal: () => ({ say: "Now the fun part. Pick a goal you can keep.", action: "hop" }),
  streak: () => ({ say: "Psst. Want to see my favourite trick?", action: "hop" }),
  streakGoal: () => ({ say: "So, how long shall we keep it burning?", mood: "curious" }),
  ready: (name) => ({ say: `Look at that, ${name}. This is really doable!`, mood: "celebrate" }),
};

/** If nothing happens for a while on a step. */
export const NUDGES: Record<StepId, string> = {
  name: "A nickname works too.",
  aim: "No wrong answers here. Go with your gut.",
  target: "Rough is fine. You can change it later.",
  subjects: "Not sure? Skip it. We can add these later.",
  now: "Zero is a perfectly good place to start.",
  goal: "Small and daily beats big and rare.",
  streak: "Go on, press it. I want to see the flame!",
  streakGoal: "A week is a lovely place to start.",
  ready: "Ready when you are!",
};

export const AIM_CUES: Record<AimKind, Cue> = {
  exam: { say: "An exam! I love a clear finish line.", mood: "cheer" },
  school: { say: "Back to class! I\u2019ll carry the books. I am one.", action: "dance" },
  skill: { say: "A new skill! Future you is already grateful.", action: "spin" },
  work: { say: "Real work, real focus. I\u2019m in.", action: "nod" },
  habit: { say: "Habits are my favourite. Tiny, daily, unstoppable.", action: "flap" },
  other: { say: "Mysterious. I like it!", mood: "curious" },
};

export const NOW_CUES: Record<number, Cue> = {
  0: { say: "Day one! The bravest page in the book.", mood: "love" },
  30: { say: "That\u2019s a real start. We can build on it.", mood: "happy" },
  90: { say: "Solid! You already have the habit.", action: "nod" },
  210: { say: "Whoa, that\u2019s serious work!", mood: "cheer" },
  300: { say: "Five hours? I need a bigger pencil!", mood: "celebrate" },
};

export const GOAL_CUES: Record<number, Cue> = {
  30: { say: "Half an hour, every day. That adds up fast.", mood: "happy" },
  60: { say: "One good hour a day. I like how you think.", action: "nod" },
  120: { say: "Two focused hours! You\u2019ll feel this one.", mood: "cheer" },
  240: { say: "Four hours! Let\u2019s make every one count.", mood: "cheer" },
  360: { say: "All in! That\u2019s top 1% effort. I\u2019ll guard the breaks.", mood: "celebrate" },
};

/** What he makes of the streak being tried out: a day studied, then a day missed. */
export const STREAK_CUES: Record<1 | 2, Cue> = {
  1: { say: "It\u2019s lit! Half an hour did that.", mood: "celebrate" },
  2: { say: "Phew! The freeze took the hit. Our flame is safe.", action: "giggle" },
};

/** A streak goal picked: `at` is its place among the choices, nearest first. */
export const streakGoalCue = (days: number, at: number): Cue => ({ say: GOAL_PICK_LINES[at], action: "plant", flag: String(days) });

export const ERASER: Cue = { say: "No rush. My pencil has an eraser.", action: "nod" };
export const PETTED = ["Hehe, that tickles!", "Aw, thanks. Back to your plan!", "Best first day ever."];

/** What he makes of a date `days` from now. */
export function dateCue(days: number): Cue {
  if (days <= 0) return { say: "That\u2019s today! Deep breath. You\u2019ve got this.", mood: "cheer" };
  if (days <= 14) return { say: `${days === 1 ? "One day" : `${days} days`}. Short and sharp. Let\u2019s use them.`, mood: "cheer" };
  if (days <= 60) return { say: `${days} days. Enough, if we start today.`, mood: "happy" };
  return { say: `${days} days! Time is on our side.`, mood: "celebrate" };
}

export function subjectCue(name: string, count: number): Cue {
  if (count === 1) return { say: `${name}, noted! Page one is ready.`, mood: "happy" };
  if (count === 2) return { say: `${name} too? Now we\u2019re talking.`, action: "hop" };
  return { say: `${count} on the list. Look at you go!`, mood: "cheer" };
}
