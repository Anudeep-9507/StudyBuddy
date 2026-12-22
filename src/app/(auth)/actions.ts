"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authErrorMessage } from "@/lib/auth/messages";
import { safeNext } from "@/lib/auth/paths";
import { landingPath } from "@/lib/onboarding/server/landing";
import { createClient } from "@/lib/supabase/server";

export interface AuthFormState {
  /** Shown under the form. */
  error?: string;
  /** Per-field messages, keyed by input name. */
  fieldErrors?: Partial<Record<"name" | "email" | "password", string>>;
  /** Set when an email was sent; the form swaps to a "check your email" message. */
  sentTo?: string;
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

export async function signIn(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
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

export async function sendSignInLink(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const email = text(form, "email").toLowerCase();
  const emailError = checkEmail(email);
  if (emailError) return { email, fieldErrors: { email: emailError } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: confirmUrl(await origin(), safeNext(text(form, "next"))) },
  });
  // Don't reveal whether an account exists: only rate limits are reported, everything else gets the same answer.
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")) {
    return { email, error: authErrorMessage(error) };
  }
  return { sentTo: email };
}

export async function signUp(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const timezone = text(form, "timezone") || "UTC";

  const fieldErrors: AuthFormState["fieldErrors"] = {
    name: !name ? "Tell us what to call you." : name.length > 60 ? "Keep it under 60 characters." : undefined,
    email: checkEmail(email),
    password: checkPassword(password),
  };
  if (fieldErrors.name || fieldErrors.email || fieldErrors.password) return { email, name, fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name, timezone },
      emailRedirectTo: confirmUrl(await origin(), "/today"),
    },
  });
  if (error) return { email, name, error: authErrorMessage(error) };

  // With email confirmation off, Supabase signs the user in straight away.
  if (data.session) redirect("/welcome");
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
  if (error && (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit")) {
    return { email, error: authErrorMessage(error) };
  }
  return { sentTo: email };
}

export async function updatePassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : "";
  const passwordError = checkPassword(password);
  if (passwordError) return { fieldErrors: { password: passwordError } };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: authErrorMessage(error) };
  redirect("/today");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
