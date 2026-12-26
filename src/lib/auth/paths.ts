/** Screens and routes a signed-out visitor may open. Everything else needs a session. */
const PUBLIC_PREFIXES = ["/login", "/signup", "/forgot-password", "/auth/"];

export function isAuthPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/** The proxy puts the address that was asked for in this request header, for layouts, which can't read it themselves. */
export const PATH_HEADER = "x-sb-path";

/** The signed-out home page. Not an auth screen, but open to everyone. */
export const isLanding = (pathname: string): boolean => pathname === "/";

/** The legal pages: open to everyone, signed in or not. */
export const isLegalPage = (pathname: string): boolean => pathname === "/privacy" || pathname === "/terms";

/** Adds where to go afterwards to the address of a screen that comes first. */
export function withNext(path: string, next: string | null | undefined): string {
  const to = safeNext(next);
  return to === "/today" ? path : `${path}?next=${encodeURIComponent(to)}`;
}

/** Whether they are on their way to a study room they were invited to. */
export const isRoomInvite = (next: string | null | undefined): boolean => safeNext(next).startsWith("/rooms?invite=");

/** Where to go after logging in: only same-site paths, never back to an auth screen. Defaults to Today. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/today";
  // Browsers read "\" as "/" and drop tabs and newlines, so "/\t/evil.com" would leave the site.
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return "/today";
  if (isAuthPath(next.split("?")[0])) return "/today";
  return next;
}
