import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { supabaseEnv } from "./env";
import { GOOGLE_LOGIN, loginError } from "@/lib/auth/google";
import { isAuthPath, isLanding, isLegalPage, PATH_HEADER, safeNext } from "@/lib/auth/paths";

/**
 * Refreshes the Supabase session on every request and keeps signed-out visitors out of the app.
 * "/" is the landing page when signed out and Today when signed in.
 * Signed-out requests for app screens go to /login?next=…; signed-in visitors to the login and signup screens go to Today.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseEnv();
  request.headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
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

  const { pathname, search } = request.nextUrl;
  // Both refresh the session when needed. Don't put other Supabase calls between createServerClient and this one.
  // App screens only need to know that there is a session: getViewer() validates it before anything is read, and
  // row security checks it again. Validating it here too would hold up every click on a tab. Login screens and "/"
  // validate, so a session that getViewer() turned down isn't sent straight back to the app.
  const validate = isAuthPath(pathname) || isLanding(pathname);
  const signedIn = validate
    ? Boolean((await supabase.auth.getClaims()).data?.claims?.sub)
    : Boolean((await supabase.auth.getSession()).data.session);

  // A login that failed after its request expired comes back to the site's address, not to /auth/callback.
  if (GOOGLE_LOGIN && isLanding(pathname) && !signedIn && request.nextUrl.searchParams.has("error")) {
    return redirectKeepingCookies(request, response, "/login", { error: loginError(request.nextUrl.searchParams) });
  }
  if (isLanding(pathname)) {
    // Home is Today once you're signed in. "/?landing=1" still shows the landing page, to check it.
    if (!signedIn || request.nextUrl.searchParams.get("landing") === "1") return response;
    return redirectKeepingCookies(request, response, "/today");
  }
  // A reset link brings its own proof, checked when the new password is saved.
  const resetLink = pathname === "/update-password" && request.nextUrl.searchParams.has("token_hash");
  if (!signedIn && !resetLink && !isAuthPath(pathname) && !isLegalPage(pathname)) {
    return redirectKeepingCookies(request, response, "/login", { next: safeNext(pathname + search) });
  }
  // A login screen showing an error (such as an unreadable profile) must not bounce a signed-in visitor back
  // to the app, or the two redirect into each other forever.
  const showingError = request.nextUrl.searchParams.has("error");
  if (signedIn && !showingError && (pathname === "/login" || pathname === "/signup")) {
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
