import { cx } from "@/lib/cx";

/** Marks a room or partner that is live right now, with an optional count. Only while actually live. */
export interface LiveBadgeProps {
  /** Default "Live". */
  label?: string;
  viewers?: number;
  className?: string;
}

export function LiveBadge({ label, viewers, className }: LiveBadgeProps) {
  return (
    <span className={cx("sb-live", className)}>
      <span className="sb-live-pill">
        <span className="sb-live-dot" aria-hidden="true" />
        {label || "Live"}
      </span>
      {typeof viewers === "number" && <span className="sb-live-count">{viewers} studying</span>}
    </span>
  );
}
