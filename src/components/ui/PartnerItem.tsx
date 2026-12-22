import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { Avatar, type Presence } from "./Avatar";
import { Icon } from "./Icon";

/** One accountability partner. Render inside <ul className="sb-list">. No likes, comments or reactions. */
export interface PartnerItemProps {
  name: string;
  src?: string;
  presence?: Presence;
  activity?: string;
  /** Minutes. */
  progress?: { done: number; goal: number };
  action?: ReactNode;
  className?: string;
}

export function PartnerItem({ name, src, presence, activity, progress, action, className }: PartnerItemProps) {
  return (
    <li className={cx("sb-partner", className)}>
      <Avatar name={name} src={src} presence={presence} />
      <div className="sb-partner-text">
        <p className="sb-partner-name">{name}</p>
        <p className="sb-partner-activity">{activity}</p>
      </div>
      {progress && (
        <span
          className="sb-partner-progress"
          role="img"
          aria-label={`${formatMinutes(progress.done)} of ${formatMinutes(progress.goal)}`}
        >
          {progress.done >= progress.goal && <Icon name="check" size={14} />}
          {`${formatMinutes(progress.done)} / ${formatMinutes(progress.goal)}`}
        </span>
      )}
      {action}
    </li>
  );
}
