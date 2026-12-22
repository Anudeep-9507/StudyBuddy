import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/paths";
import { landingPath } from "@/lib/onboarding/server/landing";
import { createClient } from "@/lib/supabase/server";

/**
 * Where links in auth emails land: sign-up confirmation, sign-in links and password reset.
 * Handles both the PKCE code and the token-hash link formats, then sends the student on.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      : { error: { code: "missing" } };

  const target = request.nextUrl.clone();
  target.search = "";
  if (error) {
    target.pathname = "/sign-in";
    target.searchParams.set("error", "link");
  } else {
    const [path, query] = (await landingPath(supabase, next)).split("?");
    target.pathname = path;
    if (query) target.search = `?${query}`;
  }
  return NextResponse.redirect(target);
}
