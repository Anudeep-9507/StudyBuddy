/**
 * The timer's alarm: a short two-note ring for "focus is over" moments, a longer one when a break ends, plus a system
 * notification when the student has allowed them and the tab is in the background. Browser-only; every call is a
 * no-op where the API is missing.
 */
let ringing: { ctx: AudioContext; done: number } | null = null;

/** Stops a ring that is still going, for when the student has already answered it. */
export function stopAlarm(): void {
  if (!ringing) return;
  window.clearTimeout(ringing.done);
  void ringing.ctx.close();
  ringing = null;
}

/** Rings `times` times, about a second each. */
export function ringAlarm(times = 2): void {
  if (typeof window === "undefined") return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    stopAlarm();
    const ctx = new Ctx();
    for (let n = 0; n < times; n++) {
      [660, 880, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        const t = ctx.currentTime + n * 1.1 + i * 0.2;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    }
    ringing = { ctx, done: window.setTimeout(stopAlarm, times * 1100 + 400) };
  } catch {
    // Audio can be blocked until the page has had a click; the Toast still shows.
  }
}

/**
 * Calls `fn` every second, also while the tab is in the background, where browsers slow page timers down to once a
 * minute and an alarm would ring late. Returns a function that stops it.
 */
export function everySecond(fn: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = fn;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = window.setInterval(fn, 1000);
    return () => window.clearInterval(id);
  }
}

export function notify(title: string, body?: string): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted" || document.visibilityState === "visible") return;
  try {
    new Notification(title, { body, icon: "/brand/studybuddy-icon.png", tag: "studybuddy-timer" });
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

/** Asks once, from a click (Start focus), so the browser shows its prompt in context. */
export function askForNotifications(): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "default") void Notification.requestPermission();
}
