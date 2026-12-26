"use client";

import { Icon, type IconName } from "@/components/ui";
import { BigFlame } from "@/components/streak/StreakParts";
import { cx } from "@/lib/cx";
import { STREAK_DAY_MINUTES } from "@/lib/study-loop/streak";

/** Nothing tried, a day studied, a day missed. */
export type StreakTry = 0 | 1 | 2;

const DAYS: { icon: IconName; label: string }[] = [
  { icon: "check", label: "Day 1" },
  { icon: "snowflake", label: "Day 2" },
];

/**
 * How streaks work, tried out instead of read: study half an hour and the flame lights, then miss a day and the
 * freeze keeps it. Not a question, so it can be passed by.
 */
export function StreakStep({ tried, onTry }: { tried: StreakTry; onTry: (t: StreakTry) => void }) {
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        {STREAK_DAY_MINUTES} minutes a day keeps your streak alive
      </h1>
      <p className="ob-lead">That&rsquo;s all a day needs, whatever your goal. You study in a room next to others, and time there is what counts.</p>

      <div className="ob-streak">
        <div className="ob-streak-top">
          <BigFlame key={tried} state={tried === 0 ? "out" : tried === 1 ? "lit" : "freed"} size={84} />
          <div className="ob-streak-count">
            <p aria-live="polite">
              <b key={Math.min(tried, 1)}>{Math.min(tried, 1)}</b> day streak
            </p>
            <span className="ob-streak-bar" aria-hidden="true">
              <i style={{ width: tried ? "100%" : 0 }} />
            </span>
            <small>
              {tried === 0 ? `0 of ${STREAK_DAY_MINUTES} min today` : tried === 1 ? `${STREAK_DAY_MINUTES} min done. Day 1 counts!` : "A freeze covered day 2."}
            </small>
          </div>
        </div>
        <ol className="ob-streak-days" aria-hidden="true">
          {DAYS.map((d, i) => (
            <li key={d.label} className={cx(i < tried && (i ? "is-frozen" : "is-done"))}>
              <i key={String(i < tried)}>{i < tried && <Icon name={d.icon} size={18} />}</i>
              {d.label}
            </li>
          ))}
        </ol>
      </div>

      <div className="ob-streak-try">
        <button type="button" className={cx("ob-tag", tried === 0 && "sb-next")} disabled={tried > 0} onClick={() => onTry(1)}>
          <Icon name="timer" size={16} />
          Study {STREAK_DAY_MINUTES} min
        </button>
        <button type="button" className={cx("ob-tag", tried === 1 && "sb-next")} disabled={tried !== 1} onClick={() => onTry(2)}>
          <Icon name="moon" size={16} />
          Miss a day
        </button>
      </div>
      <p className="ob-streak-more">
        <Icon name="snowflake" size={18} />
        You start with one streak freeze. Five study days in a row earn another, up to three.
      </p>
    </>
  );
}
