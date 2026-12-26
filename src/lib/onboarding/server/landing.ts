import "server-only";
import { withNext } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";
import { needsOnboarding } from "../status";

/**
 * Where to send someone who has just signed in: the welcome screens the first time, which lead on to `next`, otherwise `next`.
 * If the profile can't be read it is `next`; the app layout checks again.
 */
export async function landingPath(supabase: Awaited<ReturnType<typeof createClient>>, next: string): Promise<string> {
  if (next.split("?")[0] === "/update-password") return next;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return next;
  const profile = await supabase.from("profiles").select("onboarded_at, created_at").eq("id", data.user.id).maybeSingle();
  return profile.data && needsOnboarding(profile.data) ? withNext("/welcome", next) : next;
}
