/** The signed-in student, narrowed to what screens need. Safe to pass to Client Components. */
export interface Viewer {
  id: string;
  email: string | null;
  name: string;
  avatarUrl?: string;
  timezone: string;
  dailyGoalMinutes: number;
  /** Signed in for the first time: the welcome screens come before the app. */
  needsOnboarding: boolean;
}
