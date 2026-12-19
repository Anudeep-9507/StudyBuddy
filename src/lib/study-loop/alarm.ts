/**
 * A short, soft two-note chime for segment changes, plus a system notification when the student has allowed them
 * and the tab is in the background. Browser-only; every call is a no-op where the API is missing.
 */
export function chime(): void {
  if (typeof window === "undefined") return;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // Audio can be blocked until the page has had a click; the Toast still shows.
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
