"use client";

import { useSyncExternalStore } from "react";

/** Chrome, Edge and Android browsers offer to install the site; the event is kept so a button can do it later. */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();

/** Listens for the offer from the first screen on. It comes once, soon after the page loads. */
export function watchInstall(): () => void {
  const set = (next: InstallEvent | null) => {
    offer = next;
    listeners.forEach((fn) => fn());
  };
  // Not held back: a browser that shows its own small offer may still do so.
  const onOffer = (e: Event) => set(e as InstallEvent);
  const onInstalled = () => set(null);
  window.addEventListener("beforeinstallprompt", onOffer);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onOffer);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const useCanInstall = (): boolean => useSyncExternalStore(subscribe, () => offer !== null, () => false);

/** The browser's own question. True when they said yes. It can only be asked once. */
export async function install(): Promise<boolean> {
  const asked = offer;
  if (!asked) return false;
  offer = null;
  listeners.forEach((fn) => fn());
  await asked.prompt();
  return (await asked.userChoice).outcome === "accepted";
}

/** Opened from its own icon, without the browser around it. */
export const isInstalled = (): boolean => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export type Device = "iphone" | "android" | "mac" | "computer";
export function deviceOf(agent: string, touchPoints: number): Device {
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)) return "iphone";
  if (/Android/.test(agent)) return "android";
  return /Macintosh/.test(agent) ? "mac" : "computer";
}
