import { cx } from "@/lib/cx";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";

export type RevisionStatus = "due" | "overdue" | "upcoming" | "done";

const REV_ICON: Record<RevisionStatus, IconName | null> = { due: "clock", overdue: "alert", upcoming: null, done: "check" };

/** One topic in the revision inbox. Render inside <ul className="sb-list">. */
export interface RevisionItemProps {
  topic: string;
  subject?: string;
  /** e.g. "Revision 2 of 5". */
  round?: string;
  /** e.g. "21:15", "Today", "2 days", "Tomorrow". */
  when?: string;
  status?: RevisionStatus;
  onStart?: () => void;
  className?: string;
}

export function RevisionItem({ topic, subject, round, when, status = "due", onStart, className }: RevisionItemProps) {
  const icon = REV_ICON[status];
  return (
    <li className={cx("sb-rev", `sb-rev-${status}`, className)}>
      <div className="sb-rev-text">
        <p className="sb-rev-topic">{topic}</p>
        <p className="sb-rev-meta">{[subject, round].filter(Boolean).join(" \u00b7 ")}</p>
      </div>
      <span className="sb-rev-when">
        {icon && <Icon name={icon} size={14} />}
        {when}
      </span>
      {(status === "due" || status === "overdue") && onStart && (
        <Button size="sm" variant="soft" onClick={onStart} aria-label={`Revise ${topic}`}>
          Revise
        </Button>
      )}
    </li>
  );
}
