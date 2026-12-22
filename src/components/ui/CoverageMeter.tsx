import { cx } from "@/lib/cx";
import { Beads, type Bead } from "./Beads";

/** Syllabus coverage as beads (up to 40 units) or a bar, always with a written label. A meter, never a chart. */
export interface CoverageMeterProps {
  total: number;
  studied: number;
  revised: number;
  /** Default "chapters". */
  unit?: string;
  variant?: "beads" | "bar";
  showLabel?: boolean;
  className?: string;
}

export function CoverageMeter({ total, studied, revised, unit = "chapters", variant, showLabel = true, className }: CoverageMeterProps) {
  const t = total || 0;
  const s = studied || 0;
  const r = Math.min(revised || 0, s);
  const label = `${s} of ${t} ${t === 1 ? unit.replace(/s$/, "") : unit} \u00b7 ${r} revised`;
  const pct = t ? Math.round((s / t) * 100) : 0;

  let body;
  if (t <= 40 && variant !== "bar") {
    const items: Bead[] = Array.from({ length: t }, (_, i) => ({ state: i < r ? "done" : i < s ? "part" : "empty" }));
    body = <Beads items={items} size="sm" />;
  } else {
    body = (
      <span className="sb-bar" aria-hidden="true">
        <span className="sb-bar-revised" style={{ width: `${t ? (r / t) * 100 : 0}%` }} />
        <span className="sb-bar-studied" style={{ width: `${t ? ((s - r) / t) * 100 : 0}%` }} />
      </span>
    );
  }

  return (
    <div className={cx("sb-coverage", className)} role="img" aria-label={label}>
      {body}
      {showLabel && (
        <span className="sb-coverage-label">
          <strong>{pct}%</strong> {label}
        </span>
      )}
    </div>
  );
}
