import { cx } from "@/lib/cx";

/** Only for loads over about 300ms, with the section heading still visible. */
export interface SkeletonProps {
  lines?: number;
  avatar?: boolean;
  label?: string;
  className?: string;
}

export function Skeleton({ lines = 3, avatar, label, className }: SkeletonProps) {
  return (
    <div className={cx("sb-skel", className)} role="status" aria-label={label || "Loading"}>
      {avatar && <span className="sb-skel-avatar" />}
      <span className="sb-skel-lines">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="sb-skel-line" style={{ width: i === lines - 1 ? "60%" : "100%" }} />
        ))}
      </span>
    </div>
  );
}
