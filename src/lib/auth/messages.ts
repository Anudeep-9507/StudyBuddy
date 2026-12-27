import { LEGAL } from "@/lib/legal/details";

export const ACCOUNT_EXISTS = "There's already an account with this email. Login instead.";

/** Turns Supabase Auth errors into short copy that says how to fix it. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null): string {
  switch (error?.code) {
    case "invalid_credentials":
      return "That email and password don't match. Try again or reset your password.";
    case "email_not_confirmed":
      return "Confirm your email first. Open the link we sent you, and look in your spam folder too.";
    case "user_banned":
      return `This account is suspended. If you think that's a mistake, write to ${LEGAL.contactEmail}.`;
    case "user_already_exists":
    case "email_exists":
      return ACCOUNT_EXISTS;
    case "weak_password":
      return "Pick a stronger password: at least 8 characters.";
    case "same_password":
      return "Pick a password you haven't used here before.";
    case "email_address_invalid":
      return "This email address can't get mail. Check the spelling and try again.";
    case "over_email_send_rate_limit":
      // Supabase uses this code both for one address asking again too soon and for the whole site's limit.
      if (error.message?.includes("only request this after")) return "We just sent you one. Wait a minute, then try again.";
      return "We can't send more emails right now. Try again later.";
    case "email_address_not_authorized":
      return "We can't send more emails right now. Try again later.";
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
