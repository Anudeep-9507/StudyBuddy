import type { ChangeEvent } from "react";
import { cx } from "@/lib/cx";
import { Icon, type IconName } from "./Icon";

export type DeadlineStatus = "upcoming" | "soon" | "overdue" | "done";

const STATUS: Record<DeadlineStatus, { word: string | null; icon: IconName }> = {
  upcoming: { word: null, icon: "clock" },
  soon: { word: "Due soon", icon: "clock" },
  overdue: { word: "Overdue", icon: "alert" },
  done: { word: "Done", icon: "check" },
};

/** One task with a due date and a done checkbox. For the Planner; on Today, tasks appear as AgendaItems. */
export interface DeadlineRowProps {
  title: string;
  /** Pre-formatted, e.g. "Due Fri, 5:00 PM" or "Overdue by 1 day". */
  due?: string;
  subject?: string;
  status?: DeadlineStatus;
  /** Called when the checkbox changes. Without it the row is read-only. */
  onToggle?: (event: ChangeEvent<HTMLInputElement>) => void;
  className?: string;
}

export function DeadlineRow({ title, due, subject, status = "upcoming", onToggle, className }: DeadlineRowProps) {
  const s = STATUS[status];
  const checked = status === "done";
  return (
    <div className={cx("sb-deadline", `sb-deadline-${status}`, className)}>
      <input
        type="checkbox"
        className="sb-check"
        checked={checked}
        onChange={onToggle}
        readOnly={!onToggle}
        aria-label={`${checked ? "Mark not done: " : "Mark done: "}${title}`}
      />
      <div className="sb-deadline-text">
        <p className="sb-deadline-title">{title}</p>
        <p className="sb-deadline-meta">
          {subject && <span>{subject}</span>}
          {subject && due && <span aria-hidden="true">{" \u00b7 "}</span>}
          {due && <span>{due}</span>}
        </p>
      </div>
      {s.word && (
        <span className={`sb-chip sb-chip-${status}`}>
          <Icon name={s.icon} size={14} />
          {s.word}
        </span>
      )}
    </div>
  );
}
