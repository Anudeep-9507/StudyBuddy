"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";

/** A number that runs from one value to another once `run` is true. Screen readers get where it ends. */
export function CountUp({ from, to, run, ms = 900, format = String }: { from: number; to: number; run: boolean; ms?: number; format?: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!run || reduce) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / ms);
      setK(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run, reduce, ms]);
  return (
    <>
      <span aria-hidden="true">{format(reduce ? to : Math.round(from + (to - from) * k))}</span>
      <span className="sr-only">{format(to)}</span>
    </>
  );
}
