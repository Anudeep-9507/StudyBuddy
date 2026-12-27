import type { BuddyAction, BuddyMood } from "./Buddy";
import type { BuddyStimulus } from "./buddyBus";

/** How Buddy answers something the student just did. */
export interface CueReaction {
  mood: BuddyMood;
  /** A one-shot move instead of a held mood (one is picked at random). Acts play in the happy mood. */
  acts?: BuddyAction[];
  ms: number;
  lines: string[];
  /** Chance he says a line, 0 to 1. */
  talk: number;
  /** Hop over to where it happened first. */
  go?: boolean;
  /** A second beat once this one ends (a sad face, then encouragement). */
  then?: Omit<CueReaction, "then" | "go">;
}

export const CUES: Record<BuddyStimulus, CueReaction> = {
  tick: { mood: "happy", acts: ["spin", "hop", "flap"], ms: 0, talk: 0.7, go: true, lines: ["One down!", "Ticked. Nice.", "Look at you go.", "That\u2019s the spirit."] },
  untick: { mood: "curious", ms: 1600, talk: 0.5, go: true, lines: ["Changed your mind? No problem.", "Unticked. Noted."] },
  submit: { mood: "happy", acts: ["nod"], ms: 0, talk: 0.25, lines: ["On it.", "Sending that over."] },
  success: { mood: "cheer", ms: 2400, talk: 0.6, lines: ["Nice work!", "Done and dusted.", "That\u2019s progress.", "Smooth."] },
  error: {
    mood: "sad",
    ms: 2200,
    talk: 1,
    lines: ["Hmm, that didn\u2019t work.", "Oh no. That one slipped."],
    then: { mood: "cheer", ms: 2000, talk: 1, lines: ["Try once more. You\u2019ve got this.", "Not your fault. Let\u2019s try again."] },
  },
  info: { mood: "curious", ms: 1400, talk: 0, lines: [] },
  dialog: { mood: "curious", ms: 1500, talk: 0.35, lines: ["Ooh, what are we adding?", "Let me see, let me see."] },
  typing: { mood: "idle", acts: ["read"], ms: 0, talk: 0.3, go: true, lines: ["I\u2019ll read along.", "Typing away. Love it."] },
  impatient: { mood: "angry", ms: 2000, talk: 1, go: true, lines: ["Easy! It heard you the first time.", "Patience. The button\u2019s trying."] },
  "scroll-fast": { mood: "happy", acts: ["spin"], ms: 0, talk: 0.6, lines: ["Whoa, slow down!", "Wheee!", "My pages! Too fast!"] },
  "topic-started": { mood: "cheer", ms: 2200, talk: 0.7, go: true, lines: ["New topic! Let\u2019s learn it.", "Ooh, starting fresh. Good pick."] },
  "topic-done": {
    mood: "celebrate",
    ms: 3000,
    talk: 1,
    go: true,
    lines: ["Mastered! That\u2019s real progress.", "Another topic down!", "Look at that. Mastered."],
    then: { mood: "happy", acts: ["spin"], ms: 0, talk: 0, lines: [] },
  },
  "revision-done": { mood: "celebrate", ms: 2800, talk: 0.8, go: true, lines: ["Revised! It\u2019ll stick better now.", "Memory: strengthened.", "Round done. Your future self says thanks."] },
  // A whole day's schedule was copied to an empty one.
  "plan-copied": { mood: "happy", acts: ["flap", "nod"], ms: 0, talk: 0.7, go: true, lines: ["Copied, page for page.", "Same plan, fresh page.", "That page was worth reusing."] },
  // The Analysis page was opened: he reads along, or is proud of more focus than the time before.
  report: { mood: "happy", acts: ["read"], ms: 0, talk: 0.6, lines: ["Let me find that page\u2026", "I kept notes on all of this.", "Every bar is time you put in."] },
  "report-good": {
    mood: "celebrate",
    ms: 2400,
    talk: 0.7,
    lines: ["Ooh, look at those bars!", "My favourite page so far.", "You wrote this one yourself."],
    then: { mood: "happy", acts: ["dance", "nod"], ms: 0, talk: 0, lines: [] },
  },
  "report-empty": { mood: "curious", ms: 2000, talk: 0.6, lines: ["A clean page. I like the smell.", "Pencil\u2019s ready when you are."] },
  // A page with nothing on it yet (useEmptyPage): he waves, and leaves the asking to the page.
  "empty-page": { mood: "happy", acts: ["wave", "look"], ms: 0, talk: 0.7, lines: ["A fresh page! I\u2019ll hold it open.", "Blank pages are my favourite.", "Start anywhere. I\u2019ll keep your place.", "Room for a first line, right here."] },
  // They passed something on, bookmarked the site, or said "Not now" to one of his reminders (components/share).
  shared: {
    mood: "love",
    ms: 2600,
    talk: 1,
    lines: ["Off it goes! Thank you.", "Thanks for passing the page on.", "Two readers are better than one."],
    then: { mood: "happy", acts: ["dance", "flap"], ms: 0, talk: 0, lines: [] },
  },
  kept: { mood: "happy", acts: ["spin", "flap"], ms: 0, talk: 1, lines: ["See you on the next page!", "Now I\u2019m easy to find."] },
  "reminder-no": { mood: "happy", acts: ["nod"], ms: 0, talk: 1, lines: [] },
  "revision-undone": { mood: "curious", ms: 1400, talk: 0.3, go: true, lines: ["Unticked. We\u2019ll get it later."] },
};

/** When the pointer rests on him, he gets out of the way. */
export const SHOO_LINES = ["Oh! Am I in the way?", "Sorry, scooting over.", "My bad. Moving."];

/**
 * While a focus slot runs he is strict: short, stern, teacherly lines, no fun and games.
 * Cues without an entry here stay silent while strict.
 */
export const STRICT_CUE_LINES: Partial<Record<BuddyStimulus, string[]>> = {
  tick: ["Good. Next one.", "One down. Keep going."],
  success: ["Noted. Back to work.", "Fine. Eyes on the task."],
  error: ["Fix it and move on.", "Mistakes happen. Stay focused."],
  impatient: ["Patience. Focus.", "Clicking won\u2019t study for you."],
  "scroll-fast": ["Stop scrolling. Focus.", "That\u2019s not your notes. Back to work."],
  "topic-done": ["Mastered. Now the next one.", "Good work. Don\u2019t stop now."],
  "revision-done": ["Revised. Next round.", "Good. Keep the pace."],
  "plan-copied": ["Copied. Now back to this page.", "Planned. Eyes on the task."],
};

/** His own lines while strict. */
export const STRICT_LINES = {
  lifted: ["Put me down. We\u2019re mid-session.", "No joyrides during focus time!", "Hands off. Timer\u2019s running."],
  dropped: ["Fine. A short break from my post.", "Hmph. Only for a moment."],
  backToPost: ["Back to my post. Eyes on your work.", "Nice try. The timer is still running."],
  pet: [
    "Less petting, more studying.",
    "Focus first. Pets later.",
    "Poke your notes, not me.",
    "I saw that. Eyes on the page.",
    "Very funny. The timer isn\u2019t laughing.",
    "Save it for the break.",
  ],
  overpet: ["That\u2019s enough. Back to work!", "One more poke and I assign homework."],
};
