import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";

/** For secondary screens (Planner, Progress, Settings), never for dashboard zones. Never nested. */
export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Usually a ghost or soft Button, top right. */
  action?: ReactNode;
  /** Swap the border for shadow-card. Use on surface-200 grounds. */
  elevated?: boolean;
  children?: ReactNode;
}

export function Card({ title, subtitle, action, elevated, className, children, ...rest }: CardProps) {
  const hasHead = title || subtitle || action;
  return (
    <section {...rest} className={cx("sb-card", elevated && "sb-card-elevated", className)}>
      {hasHead && (
        <header className="sb-card-head">
          <div>
            {title && <h3 className="sb-card-title">{title}</h3>}
            {subtitle && <p className="sb-card-subtitle">{subtitle}</p>}
          </div>
          {action && <div className="sb-card-action">{action}</div>}
        </header>
      )}
      {children && <div className="sb-card-body">{children}</div>}
    </section>
  );
}
