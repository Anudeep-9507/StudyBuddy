"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GOOGLE_LOGIN } from "@/lib/auth/google";
import { ACCOUNT_EXISTS, authErrorMessage } from "@/lib/auth/messages";
import { safeNext, withNext } from "@/lib/auth/paths";
import { landingPath } from "@/lib/onboarding/server/landing";
import { createClient } from "@/lib/supabase/server";

export interface AuthFormState {
  /** Shown under the form. */
  error?: string;
  /** Per-field messages, keyed by input name. */
  fieldErrors?: Partial<Record<"name" | "email" | "password", string>>;
  /** Set when an email was sent; the form swaps to a "check your email" message. */
  sentTo?: string;
  /** Set once a reset link has been checked, which can only happen once: the student is logged in from then on. */
  linkUsed?: boolean;
  /** Echoes of what was typed: React resets the form after an action, so the fields refill from these. */
  email?: string;
  name?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function checkEmail(email: string): string | undefined {
  if (!email) return "Enter your email.";
  if (!EMAIL.test(email)) return "That doesn't look like an email address. Check it and try again.";
}

function checkPassword(password: string): string | undefined {
  if (password.length < 8) return "Use at least 8 characters.";
}

/** The site's own origin, for links in auth emails. */
async function origin(): Promise<string> {
  const h = await headers();
  const fromHeader = h.get("origin");
  if (fromHeader) return fromHeader;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100");
}

function confirmUrl(base: string, next: string): string {
  return `${base}/auth/confirm?next=${encodeURIComponent(next)}`;
}

export async function logIn(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const emailError = checkEmail(email);
  if (emailError || !password) {
    return { email, fieldErrors: { email: emailError, password: password ? undefined : "Enter your password." } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { email, error: authErrorMessage(error) };

  redirect(await landingPath(supabase, safeNext(text(form, "next"))));
}

/** Sends the browser to Google by way of Supabase; /auth/callback finishes the login. The same for new and existing accounts. */
export async function continueWithGoogle(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  if (!GOOGLE_LOGIN) return { error: authErrorMessage(null) };

  const back = new URL("/auth/callback", await origin());
  const next = safeNext(text(form, "next"));
  const timezone = text(form, "timezone");
  if (next !== "/today") back.searchParams.set("next", next);
  if (timezone) back.searchParams.set("tz", timezone);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    // Always ask which account: on a shared computer the last one isn't always the right one.
    options: { redirectTo: back.toString(), queryParams: { prompt: "select_account" } },
  });
  if (error) return { error: authErrorMessage(error) };
  redirect(data.url);
}

export async function signUp(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const timezone = text(form, "timezone") || "UTC";
  const next = safeNext(text(form, "next"));

  const fieldErrors: AuthFormState["fieldErrors"] = {
    name: !name ? "Tell us what to call you." : name.length > 60 ? "Keep it under 60 characters." : undefined,
    email: checkEmail(email),
    password: checkPassword(password),
  };
  if (fieldErrors.name || fieldErrors.email || fieldErrors.password) return { email, name, fieldErrors };

  const supabase = await createClient();
  // The database refuses these too; asking first gets a clear message instead of a failed sign-up.
  const temporary = await supabase.rpc("is_temporary_email", { p_email: email });
  if (temporary.error) console.error("is_temporary_email failed:", temporary.error.message);
  if (temporary.data) {
    return { email, name, fieldErrors: { email: "Temporary emails don't work here. Use your own email address." } };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name, timezone },
      emailRedirectTo: confirmUrl(await origin(), next),
    },
  });
  // With confirmation emails on, Supabase doesn't report a taken address: it answers with a user that has no identities.
  const taken = error?.code === "user_already_exists" || error?.code === "email_exists" || data.user?.identities?.length === 0;
  if (taken) return { email, name, fieldErrors: { email: ACCOUNT_EXISTS } };
  if (error) return { email, name, error: authErrorMessage(error) };

  // With email confirmation off, Supabase signs the user in straight away.
  if (data.session) redirect(withNext("/welcome", next));
  return { sentTo: email };
}

/** Sends the confirmation email again, for someone who has just signed up. */
export async function resendConfirmation(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form, "email").toLowerCase();
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: confirmUrl(await origin(), safeNext(text(form, "next"))) },
  });
  if (error) return { error: authErrorMessage(error) };
  return { sentTo: email };
}

export async function requestPasswordReset(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form, "email").toLowerCase();
  const emailError = checkEmail(email);
  if (emailError) return { email, fieldErrors: { email: emailError } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: confirmUrl(await origin(), "/update-password"),
  });
  // An address without an account isn't an error, so any error means that no email went out.
  if (error) {
    console.error("resetPasswordForEmail failed:", error.code ?? error.message);
    return { email, error: authErrorMessage(error) };
  }
  return { sentTo: email };
}

export async function updatePassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const passwordError = checkPassword(password);
  if (passwordError) return { fieldErrors: { password: passwordError } };

  const supabase = await createClient();
  const tokenHash = text(form, "token_hash");
  if (tokenHash) {
    const link = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (link.error) return { error: authErrorMessage(link.error) };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authErrorMessage(error), linkUsed: true };
  redirect("/today");
}

export async function logOut(): Promise<void> {
  const supabase = await createClient();
  // Before the login is gone. If it fails, the seat runs out by itself.
  const { error } = await supabase.rpc("exit_study_room");
  if (error) console.warn("exit_study_room failed:", error.message);
  await supabase.auth.signOut();
  redirect("/login");
}

/** Deletes the account and everything in it, then goes to the home page. Returns only when it didn't work. */
export async function deleteAccount(): Promise<{ error: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    console.error("delete_my_account failed:", error.message);
    return { error: "Your account wasn\u2019t deleted. Check your connection and try again." };
  }
  // The login no longer exists; this clears its cookies here.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
