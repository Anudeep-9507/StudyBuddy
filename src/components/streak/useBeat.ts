"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";

/** Steps through a short scene: 0, then 1 after the first time (ms), and so on. Starts at the end for reduced motion. */
export function useBeat(times: readonly number[]): number {
  const reduce = useReducedMotion();
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const timers = times.map((ms, i) => window.setTimeout(() => setBeat(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [times, reduce]);
  return reduce ? times.length : beat;
}
