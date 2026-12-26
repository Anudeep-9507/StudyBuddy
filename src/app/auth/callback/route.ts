import type { User } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { GOOGLE_LOGIN, googleProfileUpdate, loginError } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/paths";
import { landingPath } from "@/lib/onboarding/server/landing";
import { createClient } from "@/lib/supabase/server";

/**
 * Where Google logins land, by way of Supabase: swaps the one-time code for a session cookie, then sends the student
 * to the welcome screens or on to `next`. Anything that went wrong is explained on the login screen.
 */
export async function GET(request: NextRequest) {
  if (!GOOGLE_LOGIN) notFound();

  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const supabase = await createClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await fillProfile(supabase, data.user, searchParams.get("tz"));
      return NextResponse.redirect(new URL(await landingPath(supabase, next), origin));
    }
    console.warn("Google login failed:", error.code ?? error.message);
  }

  // The same address opened twice: the code is spent, but the first visit logged them in.
  const { data } = await supabase.auth.getUser();
  if (data.user) return NextResponse.redirect(new URL(await landingPath(supabase, next), origin));

  const login = new URL("/login", origin);
  login.searchParams.set("error", loginError(searchParams));
  if (next !== "/today") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

/** Adds Google's picture and the time zone to the profile. Not worth failing a login over. */
async function fillProfile(supabase: Awaited<ReturnType<typeof createClient>>, user: User, timezone: string | null) {
  const profile = await supabase
    .from("profiles")
    .select("avatar_url, timezone, onboarded_at, created_at")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile.data) return;
  const update = googleProfileUpdate(profile.data, user.user_metadata.avatar_url, timezone);
  if (!Object.keys(update).length) return;
  const { error } = await supabase.from("profiles").update(update).eq("id", user.id);
  if (error) console.warn("Saving the Google profile failed:", error.message);
}
