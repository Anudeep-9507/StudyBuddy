import { FEEDBACK_KINDS, type FeedbackKind } from "@/lib/feedback/feedback";
import type { AdminLogEntry } from "./types";

const DAY_MS = 86_400_000;

/** "Today", "Yesterday", "5 days ago", then the date. Both times are read in the admin's own time zone. */
export function ago(iso: string | null, now: Date, timeZone: string): string {
  if (!iso) return "Never";
  const day = (d: Date) => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone }).format(d));
  const at = new Date(iso);
  const days = Math.round((day(now) - day(at)) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return dateOf(iso, timeZone);
}

/** "27 Dec 2026". A plain day (YYYY-MM-DD) is that day everywhere. */
export function dateOf(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: iso.length === 10 ? "UTC" : timeZone }).format(new Date(iso));
}

/** "Sat 27 Dec", for a bar in a chart. */
export function dayName(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day));
}

/** How this week compares with the one before, in words. */
export function versus(now: number, before: number, say: (n: number) => string): string {
  if (now === before) return "Same as the week before";
  return `${say(Math.abs(now - before))} ${now > before ? "more" : "less"} than the week before`;
}

/** An admin action as a sentence without its subject: "Suspended Maya". */
export function logLine(e: AdminLogEntry): string {
  const who = e.student ?? "a deleted account";
  switch (e.action) {
    case "renamed":
      return `Changed the names of ${who}`;
    case "confirmed":
      return `Confirmed the email of ${who}`;
    case "suspended":
      return `Suspended ${who}`;
    case "unsuspended":
      return `Let ${who} back in`;
    case "deleted":
      return "Deleted an account";
    case "exported":
      return `Downloaded the data of ${who}`;
    case "room-renamed":
      return `Renamed a room to ${e.detail}`;
    case "room-closed":
      return `Closed ${e.detail}`;
    case "feedback-deleted":
      return "Deleted feedback";
    case "announced":
      return "Posted an announcement";
    case "announcement-ended":
      return "Took down the announcement";
    case "demo-people-on":
      return "Showed the demo people to everyone";
    case "demo-people-off":
      return "Took the demo people away";
  }
}

export const KIND_LABEL: Record<FeedbackKind, string> = { problem: "Problem", idea: "Idea", praise: "Praise", other: "Other" };
export const kindOf = (kind: string): FeedbackKind => FEEDBACK_KINDS.find((k) => k === kind) ?? "other";
