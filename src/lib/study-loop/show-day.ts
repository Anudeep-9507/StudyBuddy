/** Opens today's snapshot again, for the goal card (StreakMoments listens). */
const EVENT = "sb-show-day";
export const showDay = () => window.dispatchEvent(new Event(EVENT));
export function onShowDay(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
