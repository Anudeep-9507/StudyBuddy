import { cx } from "@/lib/cx";

export interface Bead {
  state?: "done" | "part" | "empty";
  /** 0 to 1: how much of a part bead is filled from the left. */
  fill?: number;
  /** A pill bead, for hours and members. */
  wide?: boolean;
}

/** The signature motif: a row of beads counted against a commitment. Always pair with words. */
export function Beads({ items, size, className }: { items: Bead[]; size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  return (
    <span className={cx("sb-beads", size && `sb-beads-${size}`, className)} aria-hidden="true">
      {items.map((b, i) => {
        const fill = b.fill == null ? null : Math.max(0, Math.min(1, b.fill));
        return (
          <span key={i} className={cx("sb-bead", `sb-bead-${b.state ?? "empty"}`, b.wide && "sb-bead-wide")}>
            {fill != null && fill > 0 && fill < 1 && <span className="sb-bead-fill" style={{ width: `${fill * 100}%` }} />}
          </span>
        );
      })}
    </span>
  );
}
