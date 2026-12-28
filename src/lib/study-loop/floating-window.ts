"use client";

import { useSyncExternalStore } from "react";
import { readSettings } from "@/lib/preferences/settings";

/**
 * The small window that keeps the timer in sight over other tabs, sites and apps (Document Picture-in-Picture: Chrome,
 * Edge, Opera and Firefox on computers; not Safari and not phones). FloatingTimer draws in it. A browser only opens one
 * from a click or key press on StudyBuddy, never by itself when the student leaves the tab, so it opens with the click
 * that starts the timer. Its page is empty and lives as long as this tab does: a reload closes it.
 */
interface PictureInPicture {
  requestWindow(options?: { width?: number; height?: number; disallowReturnToOpener?: boolean }): Promise<Window>;
}
const api = (): PictureInPicture | undefined => (window as unknown as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;

const SIZE = { width: 300, height: 80 };
/** Held while a window is open, so a click in a second StudyBuddy tab doesn't pull the window over to it. */
const LOCK = "sb-floating-timer";
/** The session whose window the student closed. It stays closed until they ask or start another. */
const CLOSED_KEY = "sb-floating-closed";
/** A window that goes this soon after the page began to unload went with the page. */
const UNLOAD_MS = 5000;

let open: Window | null = null;
let opening = false;
let unloadingAt = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The open window, or null. */
export const useFloatingWindow = (): Window | null => useSyncExternalStore(subscribe, () => open, () => null);

const never = () => () => {};
/** Whether this browser can do it. False while rendering on the server. */
export const useCanFloat = (): boolean => useSyncExternalStore(never, () => !!api(), () => false);

function readClosed(): string | null {
  try {
    return localStorage.getItem(CLOSED_KEY);
  } catch {
    return null;
  }
}
function writeClosed(sessionId: string | null) {
  try {
    if (sessionId) localStorage.setItem(CLOSED_KEY, sessionId);
    else localStorage.removeItem(CLOSED_KEY);
  } catch {
    // Private mode: the window may come back with the next click.
  }
}

/** The session on the clock, kept up to date by FloatingTimer. */
let session: string | null = null;
export function setFloatingSession(id: string | null) {
  session = id;
}

/** Opens the window. Has to be called straight from a click or key press. */
export async function openFloatingTimer(): Promise<void> {
  const pip = api();
  if (!pip || open || opening) return;
  opening = true;
  try {
    // Without the browser's own "back to tab" button, which would close the window as well. FloatingTimer has one that doesn't.
    const win = await pip.requestWindow({ ...SIZE, disallowReturnToOpener: true });
    writeClosed(null);
    dress(win);
    let release = () => {};
    void navigator.locks?.request(LOCK, { ifAvailable: true }, () => new Promise<void>((done) => (release = done)));
    const onUnload = () => {
      unloadingAt = Date.now();
    };
    window.addEventListener("beforeunload", onUnload);
    win.addEventListener("pagehide", () => {
      release();
      window.removeEventListener("beforeunload", onUnload);
      if (open !== win) return;
      open = null;
      if (Date.now() - unloadingAt > UNLOAD_MS) writeClosed(session);
      changed();
    });
    open = win;
    changed();
  } catch {
    // Turned off in the browser, or the click was too long ago. The timer itself doesn't need the window.
  } finally {
    opening = false;
  }
}

/** Opens it with a timer that starts, unless that is turned off in Settings. */
export function floatOnStart() {
  if (readSettings().floatingTimer) void openFloatingTimer();
}

/** Any click brings a missing window back while a timer runs (after a reload, or for a timer started on another device). */
export async function floatAgain(): Promise<void> {
  if (!api() || open || !session || !readSettings().floatingTimer || readClosed() === session) return;
  const { held } = (await navigator.locks?.query()) ?? {};
  if (held?.some((l) => l.name === LOCK)) return;
  await openFloatingTimer();
}

/** Closes it for the app's own reasons. By the student's own hand (`asked`), it stays closed for this session. */
export function closeFloatingTimer(asked = false) {
  const win = open;
  if (!win) return;
  open = null;
  if (asked) writeClosed(session);
  win.close();
  changed();
}

/** Gives the empty page StudyBuddy's styles, fonts and theme. */
function dress(win: Window) {
  const { document: to } = win;
  const from = document.documentElement;
  const root = to.documentElement;
  to.title = "StudyBuddy timer";
  root.lang = from.lang;
  root.className = from.className;
  for (const el of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style')) {
    const copy = to.importNode(el, true);
    // The new page has no address of its own to work a relative one out from.
    if (el instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = el.href;
    to.head.append(copy);
  }
  const theme = () => root.setAttribute("data-theme", from.getAttribute("data-theme") ?? "light");
  theme();
  const follow = new MutationObserver(theme);
  follow.observe(from, { attributes: true, attributeFilter: ["data-theme"] });
  win.addEventListener("pagehide", () => follow.disconnect());
}
