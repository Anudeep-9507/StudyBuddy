import type { BuddyAction, BuddyMood } from "@/components/buddy/Buddy";
import type { IconName } from "@/components/ui/Icon";

export type StopId = "syllabus" | "slots" | "timer" | "streak" | "freeze" | "revision" | "calendar" | "rooms" | "bell";

/** One stop of Buddy's tour: the page to open, the part of it to light up, and what he says and does there. */
export interface TourStop {
  id: StopId;
  href: string;
  /** Tried in order; the first one on screen is lit. */
  target: string[];
  icon: IconName;
  title: string;
  /** One short line. Every page can be empty here, so it explains the part instead of what is in it. */
  text: string;
  mood: BuddyMood;
  action?: BuddyAction;
}

/** The order is the order of a day: know what to learn, plan it, do it, keep it. */
export const STOPS: readonly TourStop[] = [
  {
    id: "syllabus",
    href: "/syllabus",
    target: [".sy-detail", "#main"],
    icon: "book",
    title: "Start with what to learn",
    text: "Add subjects and topics, then tick them off as you master them.",
    mood: "happy",
    action: "read",
  },
  {
    id: "slots",
    href: "/today",
    target: [".st-schedule", "#main"],
    icon: "clock",
    title: "Plan your day in slots",
    text: "One topic, one length. You always know what\u2019s next.",
    mood: "happy",
    action: "nod",
  },
  {
    id: "timer",
    href: "/today",
    target: [".st-timer", "#main"],
    icon: "timer",
    title: "Press start and focus",
    text: "The clock runs your slot and logs every minute.",
    mood: "focused",
  },
  {
    id: "streak",
    href: "/today",
    target: [".sb-streak-pill"],
    icon: "flame",
    title: "30 minutes a day earns your streak",
    text: "That\u2019s the minimum. Press start, and you\u2019re in a room.",
    mood: "cheer",
  },
  {
    id: "freeze",
    href: "/today",
    target: [".sb-streak-pill"],
    icon: "snowflake",
    title: "Miss a day? You\u2019re covered",
    text: "A freeze saves your streak. Five days in a row earn another.",
    mood: "happy",
    action: "giggle",
  },
  {
    id: "revision",
    href: "/revision",
    target: [".rv-card", "#main"],
    icon: "repeat",
    title: "Don\u2019t let it fade",
    text: "Add a topic once. It keeps coming back, just in time.",
    mood: "happy",
    action: "think",
  },
  {
    id: "calendar",
    href: "/calendar",
    target: [".stc-month", "#main"],
    icon: "calendar",
    title: "See what\u2019s coming",
    text: "Every revision has its day. Tap a date to open it.",
    mood: "happy",
    action: "adjust",
  },
  {
    id: "rooms",
    href: "/rooms",
    target: [".rm-stage", "#main"],
    icon: "users",
    title: "Study side by side",
    text: "Focus next to others and cheer them on. Friends get private rooms.",
    mood: "happy",
    action: "wave",
  },
  {
    id: "bell",
    href: "/rooms",
    target: [".sb-notices"],
    icon: "bell",
    title: "I\u2019ll give you a nudge",
    text: "Slot reminders and revisions due wait for you here.",
    mood: "happy",
    action: "hop",
  },
];
