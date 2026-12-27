"use client";

/**
 * Buddy's ears. Anything in the app can tell him what just happened with `emitBuddy`, and while any Buddy is
 * on screen he also notices plain page activity on his own: ticks, form submits, dialogs opening, typing,
 * impatient clicking and fast scrolling. Toasts report results (see Toaster), so successes and failures reach
 * him without every screen wiring him in.
 */
export type BuddyStimulus =
  | "tick"
  | "untick"
  | "submit"
  | "success"
  | "error"
  | "info"
  | "dialog"
  | "typing"
  | "impatient"
  | "scroll-fast"
  | "topic-started"
  | "topic-done"
  | "revision-done"
  | "revision-undone"
  | "plan-copied"
  | "report"
  | "report-good"
  | "report-empty"
  | "empty-page"
  | "shared"
  | "kept"
  | "reminder-no";

export interface BuddyCue {
  type: BuddyStimulus;
  /** Say this instead of one of his own lines. */
  say?: string;
  /** Where it happened, so he can hop over to look. Defaults to the focused element. */
  target?: Element | null;
  id: number;
}

type Listener = (cue: BuddyCue) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function emitBuddy(type: BuddyStimulus, opts: { say?: string; target?: Element | null } = {}) {
  if (typeof window === "undefined") return;
  const focused = document.activeElement;
  const target = opts.target !== undefined ? opts.target : focused && focused !== document.body ? focused : null;
  const cue: BuddyCue = { type, say: opts.say, target, id: ++seq };
  listeners.forEach((fn) => fn(cue));
}

/** Listen for cues. Installs the page watchers while at least one Buddy listens. */
export function listenBuddy(fn: Listener): () => void {
  listeners.add(fn);
  if (listeners.size === 1) installWatchers();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) removeWatchers();
  };
}

let teardown: (() => void) | null = null;

function installWatchers() {
  if (teardown) return;
  const clicks: { el: Element; at: number }[] = [];
  let typed = 0;
  let lastTypingCue = 0;
  let lastScroll = { y: window.scrollY, at: performance.now() };
  let lastScrollCue = 0;

  const onChange = (e: Event) => {
    const el = e.target;
    // The tick in the feedback panel is a choice, not something done.
    if (!(el instanceof HTMLInputElement) || el.closest(".bd-roamer, .bd-stage, .fb-panel")) return;
    if (el.type === "checkbox") emitBuddy(el.checked ? "tick" : "untick", { target: el });
  };
  const onSubmit = (e: Event) => {
    if (e.target instanceof HTMLFormElement) emitBuddy("submit", { target: e.target });
  };
  const onClick = (e: MouseEvent) => {
    const el = e.target instanceof Element ? e.target.closest("button, a, [role=button]") : null;
    if (!el || el.closest(".bd-roamer, .bd-stage")) return;
    const now = performance.now();
    while (clicks.length && now - clicks[0].at > 1600) clicks.shift();
    clicks.push({ el, at: now });
    if (clicks.filter((c) => c.el === el).length === 4) emitBuddy("impatient", { target: el });
  };
  const onKey = (e: KeyboardEvent) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    if (e.key.length !== 1) return;
    typed += 1;
    const now = Date.now();
    if (typed >= 6 && now - lastTypingCue > 25000) {
      typed = 0;
      lastTypingCue = now;
      emitBuddy("typing", { target: el });
    }
  };
  const onScroll = () => {
    const now = performance.now();
    const dy = Math.abs(window.scrollY - lastScroll.y);
    const dt = now - lastScroll.at;
    lastScroll = { y: window.scrollY, at: now };
    if (dt > 0 && dt < 120 && dy / dt > 4.5 && now - lastScrollCue > 8000) {
      lastScrollCue = now;
      emitBuddy("scroll-fast", { target: null });
    }
  };
  // A dialog appearing: modals, confirm dialogs.
  const seen = new WeakSet<Element>();
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (!(n instanceof Element)) continue;
        const d = n.matches("[role=dialog], dialog[open]") ? n : n.querySelector("[role=dialog], dialog[open]");
        if (d && !seen.has(d)) {
          seen.add(d);
          // Nothing is added in a share window.
          if (d.matches(".sh-modal")) return;
          emitBuddy("dialog", { target: d });
          return;
        }
      }
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });

  document.addEventListener("change", onChange, true);
  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("scroll", onScroll, { passive: true });
  teardown = () => {
    mo.disconnect();
    document.removeEventListener("change", onChange, true);
    document.removeEventListener("submit", onSubmit, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll);
  };
}

function removeWatchers() {
  teardown?.();
  teardown = null;
}
