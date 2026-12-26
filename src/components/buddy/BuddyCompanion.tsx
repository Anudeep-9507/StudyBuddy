import type { BuddyAction, BuddyMood } from "./Buddy";

/** What the app can tell Buddy, and his lines and moods for it. BuddyRoamer plays them. */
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
  pet: [
    "Hehe, that tickles.",
    "Thanks, I needed that.",
    "Best study partner ever.",
    "Okay, back to work, both of us.",
    "Hi! Yes, I\u2019m real. Well, real paper.",
    "You have very kind fingers.",
  ],
  overpet: [
    "Okay, okay! That\u2019s enough tickling.",
    "Hey! My pages are getting crumpled.",
    "That\u2019s it. I\u2019m moving.",
    "Personal space, please!",
  ],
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
