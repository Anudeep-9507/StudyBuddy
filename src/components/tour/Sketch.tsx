import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/Icon";
import { BigFlame } from "@/components/streak/StreakParts";
import type { StopId } from "@/lib/tour/stops";

const at = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * A tiny moving picture of what a stop does, for pages that are still empty. Each plays once and rests on its
 * finished state, which is also what reduced motion shows. Decoration: the card's line says the same thing.
 */
export function Sketch({ id }: { id: StopId }) {
  return (
    <div className={`tr-sketch tr-sketch-${id}`} aria-hidden="true">
      {PICTURES[id]}
    </div>
  );
}

const PICTURES: Record<StopId, React.ReactNode> = {
  syllabus: [72, 54, 64].map((w, i) => (
    <span key={w} className="tr-topic" style={at(i)}>
      <i>
        <Icon name="check" size={12} />
      </i>
      <b style={{ width: `${w}%` }} />
    </span>
  )),
  slots: ["9:00", "10:30", "4:00"].map((t, i) => (
    <span key={t} className="tr-slot" style={at(i)}>
      <em>{t}</em>
      <b />
    </span>
  )),
  timer: (
    <svg viewBox="0 0 64 64" width="72" height="72">
      <circle className="tr-ring-track" cx="32" cy="32" r="26" />
      <circle className="tr-ring" cx="32" cy="32" r="26" pathLength="1" transform="rotate(-90 32 32)" />
      <path className="tr-play" d="M27 22 L43 32 L27 42 Z" />
    </svg>
  ),
  streak: (
    <>
      <svg viewBox="0 0 64 64" width="72" height="72">
        <circle className="tr-ring-track" cx="32" cy="32" r="26" />
        <circle className="tr-ring" cx="32" cy="32" r="26" pathLength="1" transform="rotate(-90 32 32)" />
        <text x="32" y="33">30</text>
        <text x="32" y="43" className="tr-ring-unit">
          min
        </text>
      </svg>
      <Icon name="chevron" size={18} />
      <BigFlame state="lit" size={64} />
      <b>+1 day</b>
    </>
  ),
  // A missed day in the middle, and the streak goes on.
  freeze: (["check", "check", "snowflake", "check", "flame"] as const).map((icon, i) => (
    <span key={i} className={icon === "snowflake" ? "tr-day is-frozen" : "tr-day"} style={at(i)}>
      <Icon name={icon} size={icon === "check" ? 14 : icon === "flame" ? 22 : 18} />
    </span>
  )),
  revision: [1, 3, 7, 14, 30].map((d, i) => (
    <span key={d} className="tr-round" style={at(i)}>
      <i />
      <em>Day {d}</em>
    </span>
  )),
  calendar: Array.from({ length: 14 }, (_, i) => <i key={i} className={[2, 4, 8, 12].includes(i) ? "is-due" : undefined} style={at(i / 3)} />),
  rooms: [0, 1, 2, 3].map((i) => (
    <span key={i} className="tr-mate" style={at(i)}>
      <Icon name="users" size={16} />
    </span>
  )),
  bell: (
    <>
      <span className="tr-bell">
        <Icon name="bell" size={22} />
      </span>
      <span className="tr-nudge">Your next slot starts in 5 min</span>
    </>
  ),
};
