import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { needsOnboarding } from "@/lib/onboarding/status";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "./types";

export type { Viewer };

/**
 * Reads the session and the profile once per request. Redirects to sign-in when there is no valid session.
 * It reads cookies, so call it from a component behind a <Suspense> boundary (cacheComponents is on).
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect("/sign-in");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url, timezone, daily_goal_minutes, onboarded_at, created_at")
    .eq("id", claims.sub)
    .maybeSingle();

  // The auth trigger creates the profile; without one the account is incomplete, so start over.
  if (!profile) redirect("/sign-in?error=profile");

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: profile.display_name,
    avatarUrl: profile.avatar_url ?? undefined,
    timezone: profile.timezone,
    dailyGoalMinutes: profile.daily_goal_minutes,
    needsOnboarding: needsOnboarding(profile),
  };
});
