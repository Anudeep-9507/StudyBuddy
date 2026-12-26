import { needsOnboarding } from "@/lib/onboarding/status";

/**
 * Whether people can log in with Google. Set aside on 25 December 2026 until StudyBuddy has its own domain, which Google
 * asks for before it verifies an app. All the code is kept: this one switch hides the button, closes /auth/callback and
 * leaves Google out of the legal pages. Before turning it on, follow "Google login" in handoff.md.
 */
export const GOOGLE_LOGIN: boolean = false;

/** Why a Google login didn't finish, as the login screen's `error` value. */
export type LoginError = "google" | "google_cancelled" | "google_refused" | "link";

/** Reads the error Supabase Auth adds to the address when it sends someone back without a login code. */
export function loginError(params: URLSearchParams): LoginError {
  const code = params.get("error_code");
  // An emailed link, not Google: Supabase reports those the same way.
  if (code === "otp_expired") return "link";
  // Google's own "Cancel". Supabase's refusals also say access_denied, but come with a code.
  if (params.get("error") === "access_denied" && !code) return "google_cancelled";
  // The database turned the new account down, as it does for temporary email addresses.
  if (params.get("error_description")?.startsWith("Database error saving new user")) return "google_refused";
  return "google";
}

interface GoogleProfile {
  avatar_url: string | null;
  timezone: string;
  onboarded_at: string | null;
  created_at: string;
}

/**
 * What a Google login adds to the profile the sign-up trigger made: the picture, and for a new account the browser's
 * time zone, which the sign-up form would have sent. A name, a time zone or a picture of the student's own is kept.
 */
export function googleProfileUpdate(
  profile: GoogleProfile,
  picture: unknown,
  timezone: string | null,
): { avatar_url?: string; timezone?: string } {
  const update: { avatar_url?: string; timezone?: string } = {};
  // Google's picture addresses change with the picture, so one of theirs is replaced.
  const replaceable = !profile.avatar_url || /^https:\/\/[^/]+\.googleusercontent\.com\//.test(profile.avatar_url);
  if (typeof picture === "string" && picture.startsWith("https://") && replaceable && picture !== profile.avatar_url) {
    update.avatar_url = picture;
  }
  if (timezone && timezone !== profile.timezone && profile.timezone === "UTC" && needsOnboarding(profile) && isTimezone(timezone)) {
    update.timezone = timezone;
  }
  return update;
}

function isTimezone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}
