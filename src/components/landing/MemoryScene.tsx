"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "@/components/buddy/useReducedMotion";
import { Button, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { EBBINGHAUS, keptAlone, keptWithRevisions, LAST_DAY, REVISION_DAYS } from "@/lib/landing/memory";
import { playFinish, playStop } from "@/lib/tour/sounds";
import { cueBuddy } from "./guide-bus";

const W = 1000;
const H = 380;
const TOP = 16;
const N = 420;
const MORPH_MS = 700;

/* A square-root time axis: the first day matters most, and gets the room. */
const xOf = (day: number) => Math.sqrt(day / LAST_DAY) * W;
const dayAt = (x: number) => (x / W) ** 2 * LAST_DAY;
const yOf = (kept: number) => TOP + (1 - kept) * (H - TOP);
const DAYS = Array.from({ length: N + 1 }, (_, i) => dayAt((i / N) * W));
const lineOf = (kept: number[]) => kept.map((k, i) => `${i ? "L" : "M"}${((i / N) * W).toFixed(1)} ${yOf(k).toFixed(1)}`).join("");
const MEASURED = lineOf(DAYS.map(keptAlone));

const pct = (k: number) => `${Math.round(k * 100)}%`;

/** Ebbinghaus's measured curve, and what tapping the revision days does to it. */
export function MemoryScene() {
  const reduce = useReducedMotion();
  const [revised, setRevised] = useState<number[]>([]);
  const [kept, setKept] = useState(() => DAYS.map(keptAlone));
  const [hover, setHover] = useState<number | null>(null);
  const current = useRef(kept);
  const all = revised.length === REVISION_DAYS.length;

  useEffect(() => {
    const from = current.current;
    const to = DAYS.map((d) => keptWithRevisions(d, revised));
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      start ||= now;
      const t = reduce ? 1 : Math.min(1, (now - start) / MORPH_MS);
      const k = 1 - (1 - t) ** 3;
      current.current = to.map((v, i) => from[i] + (v - from[i]) * k);
      setKept(current.current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [revised, reduce]);

  /** The next day to tap, which pulses. */
  const next = REVISION_DAYS.find((d) => !revised.includes(d));

  const toggle = (day: number) => {
    const on = !revised.includes(day);
    const now = on ? [...revised, day] : revised.filter((d) => d !== day);
    const left = REVISION_DAYS.find((d) => !now.includes(d));
    setRevised(now);
    const hint = left ? `Now tap *Day ${left}*.` : null;
    if (!on) return cueBuddy({ stop: "memory", hint, say: "Oh! There it goes.", mood: "sad" });
    if (!left) {
      playFinish();
      cueBuddy({ stop: "memory", hint, say: "Look at that line. I keep these dates for you.", mood: "celebrate" });
    } else {
      playStop(now.length);
      cueBuddy({ stop: "memory", hint, say: now.length === 1 ? "Up it goes!" : "Flatter every time.", mood: "cheer" });
    }
  };

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let near = 0;
    EBBINGHAUS.forEach((p, i) => {
      if (Math.abs(xOf(p.day) - x) < Math.abs(xOf(EBBINGHAUS[near].day) - x)) near = i;
    });
    setHover(near);
  };
  const tip = hover === null ? null : EBBINGHAUS[hover];
  const line = lineOf(kept);

  return (
    <figure className="ld-memory">
      <div className="ld-plot" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="How much of what was learned is kept over 31 days, with and without revision">
          {[1, 0.5, 0].map((k) => (
            <path key={k} className="ld-grid" d={`M0 ${yOf(k)}H${W}`} />
          ))}
          {revised.length > 0 && <path className="ld-area" d={`${line}L${W} ${H}L0 ${H}Z`} />}
          <path className="ld-line-alone" d={MEASURED} />
          {revised.length > 0 && <path className="ld-line-kept" d={line} />}
        </svg>
        <span className="ld-plot-top" style={{ top: `${(yOf(1) / H) * 100}%` }} data-perch data-size="104" data-size-phone="64" data-x="0.98" />
        <span className="ld-y" style={{ top: `${(yOf(1) / H) * 100}%` }}>
          All of it
        </span>
        <span className="ld-y is-half" style={{ top: `${(yOf(0.5) / H) * 100}%` }}>
          Half
        </span>
        {EBBINGHAUS.map((p, i) => (
          <i key={p.label} className="ld-dot" data-on={hover === i || undefined} style={{ left: `${xOf(p.day) / 10}%`, top: `${(yOf(p.kept) / H) * 100}%` }} />
        ))}
        {tip && (
          <p className="ld-tip" style={{ left: `clamp(80px, ${xOf(tip.day) / 10}%, calc(100% - 80px))`, top: `${(yOf(tip.kept) / H) * 100}%` }}>
            <strong>{pct(tip.kept)}</strong> after {tip.label}
          </p>
        )}
        <span className="ld-end" style={{ top: `${(yOf(0.211) / H) * 100}%` }}>
          <i className="is-alone" />
          No revision, measured
        </span>
        {revised.length > 0 && (
          <span className={cx("ld-end is-kept", kept[N] < 0.75 && "is-over")} style={{ top: `${(yOf(kept[N]) / H) * 100}%` }}>
            <i />
            With revisions, illustrated
          </span>
        )}
      </div>

      <div className="ld-days-axis" role="group" aria-label="Revise on">
        {REVISION_DAYS.map((d) => (
          <button key={d} type="button" aria-pressed={revised.includes(d)} style={{ left: `${xOf(d) / 10}%` }} onClick={() => toggle(d)}>
            <i className={d === next ? "ld-ask" : undefined}>
              <Icon name={revised.includes(d) ? "check" : "plus"} size={16} />
            </i>
            Day {d}
          </button>
        ))}
      </div>

      <figcaption>
        <p>
          Grey dots: what Hermann Ebbinghaus still had of his memorised lists, listed in{" "}
          <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4492928" target="_blank" rel="noreferrer">
            Murre and Dros, 2015
          </a>
          . The blue line is a sketch of what revision does, not a measurement.
        </p>
        <Button
          variant="soft"
          onClick={() => {
            if (all) {
              setRevised([]);
              return cueBuddy({ stop: "memory", hint: "Tap *Day 1* to pull it back up." });
            }
            setRevised([...REVISION_DAYS]);
            playFinish();
            cueBuddy({ stop: "memory", hint: null, say: "All five. I keep these dates for you.", mood: "celebrate" });
          }}
        >
          {all ? "Clear the days" : "Revise all five"}
        </Button>
      </figcaption>
      <table className="sr-only">
        <caption>Kept without revision</caption>
        <tbody>
          {EBBINGHAUS.map((p) => (
            <tr key={p.label}>
              <th scope="row">After {p.label}</th>
              <td>{pct(p.kept)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
