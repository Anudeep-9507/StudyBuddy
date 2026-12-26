"use client";

import type { ISODate } from "./dates";

/** Asks Today to open the form for a new slot on `day`, from any screen. It waits here until Today is on screen. */
let wanted: ISODate | null = null;
const EVENT = "sb-plan-day";

export function planDay(day: ISODate) {
  wanted = day;
  window.dispatchEvent(new Event(EVENT));
}

/** Today listens. An ask made before it was on screen is answered at once. */
export function onPlanDay(fn: (day: ISODate) => void): () => void {
  const answer = () => {
    if (!wanted) return;
    const day = wanted;
    wanted = null;
    fn(day);
  };
  // After the first paint, so the form opens over the page rather than with it.
  const id = window.setTimeout(answer, 0);
  window.addEventListener(EVENT, answer);
  return () => {
    window.clearTimeout(id);
    window.removeEventListener(EVENT, answer);
  };
}
