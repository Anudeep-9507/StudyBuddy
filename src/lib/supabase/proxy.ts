import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { supabaseEnv } from "./env";
import { isAuthPath, isLanding, safeNext } from "@/lib/auth/paths";

/**
 * Refreshes the Supabase session on every request and keeps signed-out visitors out of the app.
 * "/" is the landing page when signed out and Today when signed in.
 * Signed-out requests for app screens go to /sign-in?next=…; signed-in visitors to the sign-in screens go to Today.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [header, value] of Object.entries(headers ?? {})) response.headers.set(header, value);
      },
    },
  });

  // Validates the JWT and refreshes it when needed. Don't put code between createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  if (isLanding(pathname)) {
    // Home is Today once you're signed in. "/?landing=1" still shows the landing page, to check it.
    if (!signedIn || request.nextUrl.searchParams.get("landing") === "1") return response;
    return redirectKeepingCookies(request, response, "/today");
  }
  if (!signedIn && !isAuthPath(pathname)) {
    return redirectKeepingCookies(request, response, "/sign-in", { next: safeNext(pathname + search) });
  }
  // A sign-in screen showing an error (such as an unreadable profile) must not bounce a signed-in visitor back
  // to the app, or the two redirect into each other forever.
  const showingError = request.nextUrl.searchParams.has("error");
  if (signedIn && !showingError && (pathname === "/sign-in" || pathname === "/sign-up")) {
    return redirectKeepingCookies(request, response, safeNext(request.nextUrl.searchParams.get("next")));
  }
  return response;
}

function redirectKeepingCookies(
  request: NextRequest,
  from: NextResponse,
  pathname: string,
  params: Record<string, string> = {},
) {
  const target = request.nextUrl.clone();
  const [path, query] = pathname.split("?");
  target.pathname = path;
  target.search = query ? `?${query}` : "";
  for (const [k, v] of Object.entries(params)) {
    if (v && v !== "/today") target.searchParams.set(k, v);
  }
  const redirect = NextResponse.redirect(target);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}
