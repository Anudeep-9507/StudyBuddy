import { cx } from "@/lib/cx";
import { Beads } from "./Beads";
import { Icon } from "./Icon";

export interface StreakDay {
  /** Short label shown under the dot, e.g. "M" or "Mon". */
  label: string;
  state: "done" | "missed" | "today" | "future";
}

const STATE_WORD: Record<StreakDay["state"], string> = {
  done: "studied",
  missed: "missed",
  today: "today, not yet studied",
  future: "upcoming",
};

/** The current streak with a dot per recent day. `compact` on Today, full on Progress. No freezes or rewards. */
export interface StreakTrackerProps {
  count: number;
  days: StreakDay[];
  /** One caption line with tiny beads: the dashboard form. */
  compact?: boolean;
  /** Badge text. Default "Streak". */
  label?: string;
  className?: string;
}

export function StreakTracker({ count = 0, days = [], compact, label, className }: StreakTrackerProps) {
  if (compact) {
    const aria = `${count}-day streak. ${days.map((d) => `${d.label} ${STATE_WORD[d.state]}`).join(", ")}`;
    return (
      <span className={cx("sb-streak-compact", className)} role="img" aria-label={aria}>
        <Icon name="flame" size={14} />
        <span>{count}-day streak</span>
        <Beads
          size="xs"
          items={days.map((d) => ({ state: d.state === "done" ? "done" : d.state === "today" ? "part" : "empty" }))}
        />
      </span>
    );
  }
  return (
    <div className={cx("sb-streak", className)}>
      <div className="sb-streak-head">
        <span className="sb-streak-count">
          {count}
          <span className="sb-streak-unit">{count === 1 ? " day" : " days"}</span>
        </span>
        <span className="sb-streak-badge">
          <Icon name="flame" size={14} />
          {label || "Streak"}
        </span>
      </div>
      <ol className="sb-streak-days" aria-label={`Last ${days.length} days`}>
        {days.map((d, i) => (
          <li key={i} className="sb-sday">
            <span className={`sb-dot sb-dot-${d.state}`} role="img" aria-label={`${d.label}: ${STATE_WORD[d.state]}`}>
              {d.state === "done" && <Icon name="check" size={14} />}
            </span>
            <span className="sb-sday-label" aria-hidden="true">
              {d.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
