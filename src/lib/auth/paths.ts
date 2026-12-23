/** Screens and routes a signed-out visitor may open. Everything else needs a session. */
const PUBLIC_PREFIXES = ["/sign-in", "/sign-up", "/forgot-password", "/auth/"];

export function isAuthPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/** The signed-out home page. Not an auth screen, but open to everyone. */
export const isLanding = (pathname: string): boolean => pathname === "/";

/** Where to go after signing in: only same-site paths, never back to an auth screen. Defaults to Today. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/today";
  // Browsers read "\" as "/" and drop tabs and newlines, so "/\t/evil.com" would leave the site.
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return "/today";
  if (isAuthPath(next.split("?")[0])) return "/today";
  return next;
}
