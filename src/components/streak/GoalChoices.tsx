import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { examDay } from "@/lib/study-loop/exam";
import type { Streak } from "@/lib/study-loop/streak";
import { goalDay, goalFeel } from "@/lib/study-loop/streak-goal";
import "./streak.css";

/** The streak goals to pick from. Real radio buttons underneath, so the arrow keys and screen readers work. */
export function GoalChoices({ options, value, onPick }: { options: readonly number[]; value: number | undefined; onPick: (days: number) => void }) {
  return (
    <div className={cx("sg-choices", value === undefined && "is-asking")} role="radiogroup" aria-label="Your streak goal">
      {options.map((days) => (
        <label key={days} className="sg-choice">
          <input type="radio" name="streak-goal" checked={value === days} onChange={() => onPick(days)} />
          <span className="sg-days">
            <b>{days}</b> days
          </span>
          <small>{goalFeel(days)}</small>
          <span className="sg-check">
            <Icon name="check" size={14} />
          </span>
        </label>
      ))}
    </div>
  );
}

/** The first day the picked goal can be reached. Its line is there before a pick, so nothing moves. */
export function GoalWhen({ goal, streak }: { goal: number | undefined; streak: Pick<Streak, "streak" | "todayDone" | "today"> }) {
  return (
    <p className="sg-when" aria-live="polite">
      {goal !== undefined && (
        <>
          <Icon name="flag" size={16} />
          Study daily and you&rsquo;re there on {examDay(goalDay(goal, streak), streak.today)}.
        </>
      )}
    </p>
  );
}

/** How far the streak is towards its goal. */
export function GoalTrack({ streak, goal }: { streak: number; goal: number }) {
  const done = Math.min(streak, goal);
  return (
    <div className="sg-track">
      <span className="sg-track-bar" role="progressbar" aria-label="Streak goal" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={done} aria-valuetext={`${done} of ${goal} days`}>
        <i style={{ width: `${(done / goal) * 100}%` }} />
      </span>
      <span className={cx("sg-track-end", done >= goal && "is-done")} aria-hidden="true">
        <Icon name="flag" size={14} />
        {done} of {goal}
      </span>
    </div>
  );
}
