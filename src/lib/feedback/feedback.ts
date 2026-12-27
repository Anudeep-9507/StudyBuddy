import type { AimWords } from "@/lib/aim-words";

/** What kind of feedback it is. The database accepts the same list (migration feedback). */
export const FEEDBACK_KINDS = ["problem", "idea", "praise", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** The part of the app it is about, by the first piece of its address. "app" is all of it. */
export const FEEDBACK_PLACES = ["app", "today", "syllabus", "revision", "calendar", "rooms", "analysis", "tests", "settings"] as const;
export type FeedbackPlace = (typeof FEEDBACK_PLACES)[number];

export const FEEDBACK_COMMENT_MAX = 1000;

/** Everything that is sent. Who sent it is stored only with `share`: without it the panel promises that the profile isn't shared. */
export interface Feedback {
  kind: FeedbackKind;
  place: FeedbackPlace;
  comment: string;
  /** They ticked "Share my profile". */
  share: boolean;
}

/** The part of the app an address belongs to, picked for them when the panel opens. */
export function placeOf(pathname: string): FeedbackPlace {
  const first = pathname.split("/")[1];
  return FEEDBACK_PLACES.find((p) => p === first) ?? "app";
}

/** The parts by the names the menu gives them. */
export function placeNames(w: AimWords): { value: FeedbackPlace; label: string }[] {
  const names: Record<FeedbackPlace, string> = {
    app: "All of StudyBuddy",
    today: "Today",
    syllabus: w.plan,
    revision: w.review.page,
    calendar: "Calendar",
    rooms: "Rooms",
    analysis: "Analysis",
    tests: "Tests",
    settings: "Settings",
  };
  return FEEDBACK_PLACES.map((value) => ({ value, label: names[value] }));
}

/** True for something the panel could have sent. */
export function isFeedback(f: Feedback): boolean {
  return FEEDBACK_KINDS.includes(f.kind) && FEEDBACK_PLACES.includes(f.place) && typeof f.comment === "string" && typeof f.share === "boolean" && f.comment.trim().length <= FEEDBACK_COMMENT_MAX;
}
