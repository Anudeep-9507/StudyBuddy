import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Icon, type IconName } from "./Icon";

/** Says what will appear here and the next step, with one soft Button. */
export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon = "book", title, body, action, className }: EmptyStateProps) {
  return (
    <div className={cx("sb-empty", className)}>
      <span className="sb-empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <p className="sb-empty-title">{title}</p>
      {body && <p className="sb-empty-body">{body}</p>}
      {action}
    </div>
  );
}
