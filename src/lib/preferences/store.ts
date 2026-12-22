"use client";

import { useSyncExternalStore } from "react";

/**
 * Device-level preferences kept in localStorage: the colour theme and how Buddy appears.
 * When accounts exist these can move to the user's profile; the hooks stay the same.
 */
export type Theme = "light" | "dark";
export type BuddyPreference = "show" | "muted" | "hidden";

export const THEME_KEY = "sb-theme";
const BUDDY_KEY = "sb-buddy";

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_KEY || e.key === BUDDY_KEY) {
      if (e.key === THEME_KEY) applyTheme(readTheme());
      fn();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
const notify = () => listeners.forEach((fn) => fn());

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Private mode or storage full: the choice still applies to this page. */
  }
}

function readTheme(): Theme {
  return read(THEME_KEY) === "dark" ? "dark" : "light";
}
function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

/** Light is the default; dark is for late-night study. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"),
    () => "light" as Theme,
  );
  const setTheme = (next: Theme) => {
    write(THEME_KEY, next);
    applyTheme(next);
    notify();
  };
  return [theme, setTheme];
}

/** Anyone can mute Buddy's speech or hide him entirely. */
export function useBuddyPreference(): [BuddyPreference, (pref: BuddyPreference) => void] {
  const pref = useSyncExternalStore(
    subscribe,
    () => {
      const v = read(BUDDY_KEY);
      return v === "muted" || v === "hidden" ? v : "show";
    },
    () => "show" as BuddyPreference,
  );
  const setPref = (next: BuddyPreference) => {
    write(BUDDY_KEY, next);
    notify();
  };
  return [pref, setPref];
}

/** Runs in <head> before first paint so a saved dark theme never flashes light. */
export const themeScript = `(function(){try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}})()`;
