"use client";

/** A background tab waits this long, so a StudyBuddy tab the student is looking at goes first. */
const HIDDEN_TAB_WAIT_MS = 1500;
const last = new Map<string, string>();

/** Does something once per event, whichever screens and tabs notice it. `key` is the kind of event, `id` this one. */
export function oncePerBrowser(key: string, id: string, act: () => void): void {
  const go = () => {
    const before = last.get(key) ?? null;
    let heard = before;
    try {
      heard = localStorage.getItem(key) ?? before;
      localStorage.setItem(key, id);
    } catch {
      // Private mode: this tab still knows.
    }
    if (heard === id || before === id) return;
    last.set(key, id);
    act();
  };
  if (document.visibilityState === "visible") go();
  else window.setTimeout(go, HIDDEN_TAB_WAIT_MS);
}
