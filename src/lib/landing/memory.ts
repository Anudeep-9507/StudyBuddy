/**
 * The numbers behind the landing page's memory chart.
 * Ebbinghaus's own results, as listed in Murre & Dros (2015), PLOS ONE 10(7), table 3. "Kept" is savings: how much of
 * the first effort he didn't have to repeat when he learned the same list again.
 */
export const EBBINGHAUS: readonly { day: number; label: string; kept: number }[] = [
  { day: 1 / 72, label: "20 minutes", kept: 0.582 },
  { day: 1 / 24, label: "1 hour", kept: 0.442 },
  { day: 9 / 24, label: "9 hours", kept: 0.358 },
  { day: 1, label: "1 day", kept: 0.337 },
  { day: 2, label: "2 days", kept: 0.278 },
  { day: 6, label: "6 days", kept: 0.254 },
  { day: 31, label: "31 days", kept: 0.211 },
];

/** The app's Balanced schedule. */
export const REVISION_DAYS = [1, 3, 7, 14, 30] as const;
export const LAST_DAY = 31;

/** What was kept after `day` days with no revision, read straight between his measurements. */
export function keptAlone(day: number): number {
  let from = { day: 0, kept: 1 };
  for (const p of EBBINGHAUS) {
    if (day <= p.day) return from.kept + ((p.kept - from.kept) * (day - from.day)) / (p.day - from.day);
    from = p;
  }
  return from.kept;
}

/**
 * A sketch, not data: every revision brings a topic back to full and makes the next fall slower and shallower.
 * The page labels it as an illustration.
 */
export function keptWithRevisions(day: number, revised: readonly number[]): number {
  const past = revised.filter((d) => d <= day).sort((a, b) => a - b);
  if (!past.length) return keptAlone(day);
  const since = day - past[past.length - 1];
  const floor = 1 - 0.66 * 0.62 ** past.length;
  return floor + (1 - floor) * Math.exp(-since / (1.2 * 1.9 ** past.length));
}
