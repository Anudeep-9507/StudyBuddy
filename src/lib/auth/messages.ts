/** Turns Supabase Auth errors into short copy that says how to fix it. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "That email and password don't match. Try again or reset your password.";
    case "email_not_confirmed":
      return "Confirm your email first. Open the link we sent you.";
    case "user_already_exists":
    case "email_exists":
      return "There's already an account with this email. Sign in instead.";
    case "weak_password":
      return "Pick a stronger password: at least 8 characters.";
    case "same_password":
      return "Pick a password you haven't used here before.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries. Wait a minute, then try again.";
    case "otp_expired":
      return "That link has expired. Ask for a new one.";
    case "signup_disabled":
      return "New accounts are turned off right now.";
    default:
      return "Something went wrong on our side. Try again in a moment.";
  }
}
