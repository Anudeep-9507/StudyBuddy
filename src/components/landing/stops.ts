import type { BuddyAction, BuddyMood } from "@/components/buddy/Buddy";

/** Buddy's stops down the landing page. `id` is the section's id; he stands on that section's [data-perch]. */
export interface LandingStop {
  id: string;
  label: string;
  /** Said once, the first time he lands. */
  say?: string;
  /** What to press here, with its name between *stars*, which highlights it. Shown until it is done, also from the corner. Sections change it through the guide bus. */
  hint?: string;
  mood?: BuddyMood;
  action?: BuddyAction;
}

export const LANDING_STOPS: readonly LandingStop[] = [
  { id: "top", label: "Start", say: "Hi, I\u2019m Buddy! Keep an eye on those words.", action: "wave" },
  { id: "syllabus", label: "Syllabus", hint: "*Tick* a topic. It feels good.", action: "look" },
  { id: "focus", label: "Focus", hint: "Press *Start*. I\u2019ll put my glasses on.", action: "nod" },
  { id: "memory", label: "Memory", hint: "See that drop? Tap *Day 1* to pull it back up.", action: "think" },
  { id: "more", label: "Features", say: "A few more things from my shelf.", action: "read" },
  { id: "rooms", label: "Rooms", hint: "One desk is free. Tap *Take a seat*.", action: "wave" },
  { id: "days", label: "Your 90 days", hint: "*Slide me* and watch the sky.", action: "look" },
  { id: "start", label: "Day one", hint: "Ready when you are. Press *Start today*!", mood: "cheer" },
  { id: "research", label: "Research", say: "I am a book. I check my sources.", action: "read" },
  { id: "questions", label: "Questions", say: "Ask away. I\u2019m an open book.", action: "wave" },
];
