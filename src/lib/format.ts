/** Minutes as the design system writes durations: "50 min", "2h", "2h 05m". */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0));
  const hours = Math.floor(m / 60);
  const rest = m % 60;
  if (!hours) return `${rest} min`;
  return `${hours}h${rest ? ` ${String(rest).padStart(2, "0")}m` : ""}`;
}

/** Seconds as clock digits: "17:48". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
