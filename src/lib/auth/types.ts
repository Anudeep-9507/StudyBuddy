import type { AimKind } from "@/lib/study-loop/exam";

/** The signed-in student, narrowed to what screens need. Safe to pass to Client Components. */
export interface Viewer {
  id: string;
  email: string | null;
  name: string;
  /** What friends find them by. Everyone gets one with their account. */
  username: string;
  avatarUrl?: string;
  timezone: string;
  dailyGoalMinutes: number;
  /** Signed in for the first time: the welcome screens come before the app. */
  needsOnboarding: boolean;
  /** What they are working towards (exam_plans.kind); null before they have said. Sets the app's words (lib/aim-words.ts). */
  aim: AimKind | null;
}
