import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/paths";
import { landingPath } from "@/lib/onboarding/server/landing";
import { createClient } from "@/lib/supabase/server";

/**
 * Where links in auth emails land: sign-up confirmation and password reset.
 * Handles both the PKCE code and the token-hash link formats, then sends the student on. Our own templates
 * (supabase/templates) use the token hash, which also works when the email is opened on another device.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const target = request.nextUrl.clone();
  target.search = "";

  // The reset link is spent when the new password is saved, not here: mail scanners open links before people do.
  if (tokenHash && type === "recovery") {
    target.pathname = "/update-password";
    target.searchParams.set("token_hash", tokenHash);
    return NextResponse.redirect(target);
  }

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : { error: { code: "missing" } };

  // The same link opened twice: it is spent, but the first visit logged them in.
  const loggedIn = !error || Boolean((await supabase.auth.getUser()).data.user);
  if (error && next === "/update-password") {
    target.pathname = "/forgot-password";
    target.searchParams.set("error", "link");
  } else if (!loggedIn) {
    target.pathname = "/login";
    target.searchParams.set("error", "link");
  } else {
    const [path, query] = (await landingPath(supabase, next)).split("?");
    target.pathname = path;
    if (query) target.search = `?${query}`;
  }
  return NextResponse.redirect(target);
}
