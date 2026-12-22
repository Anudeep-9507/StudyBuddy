/**
 * When onboarding arrived. Accounts made before it are already using StudyBuddy, so they never see it, even though
 * their profiles.onboarded_at is empty.
 */
const ONBOARDING_SINCE = Date.parse("2026-12-22T13:00:00Z");

/** Whether someone still has to go through the welcome screens. */
export function needsOnboarding(profile: { onboarded_at: string | null; created_at: string }): boolean {
  return !profile.onboarded_at && Date.parse(profile.created_at) >= ONBOARDING_SINCE;
}
