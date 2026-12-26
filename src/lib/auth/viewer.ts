import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { needsOnboarding } from "@/lib/onboarding/status";
import { AIM_KINDS, type AimKind } from "@/lib/study-loop/exam";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "./types";

export type { Viewer };

/**
 * Reads the session and the profile once per request. Redirects to login when there is no valid session.
 * It reads cookies, so call it from a component behind a <Suspense> boundary (cacheComponents is on).
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect("/login");

  const [{ data: profile }, { data: plan }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, username, avatar_url, timezone, daily_goal_minutes, onboarded_at, created_at")
      .eq("id", claims.sub)
      .maybeSingle(),
    supabase.from("exam_plans").select("kind").eq("user_id", claims.sub).maybeSingle(),
  ]);

  // The auth trigger creates the profile; without one the account is incomplete, so start over.
  if (!profile) redirect("/login?error=profile");

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: profile.display_name,
    username: profile.username,
    avatarUrl: profile.avatar_url ?? undefined,
    timezone: profile.timezone,
    dailyGoalMinutes: profile.daily_goal_minutes,
    needsOnboarding: needsOnboarding(profile),
    aim: plan && (AIM_KINDS as readonly string[]).includes(plan.kind) ? (plan.kind as AimKind) : null,
  };
});
