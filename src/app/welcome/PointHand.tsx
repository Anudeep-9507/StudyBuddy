import { POINT } from "@/components/buddy/BuddyHands";
import { cx } from "@/lib/cx";

/** One of Buddy's mittens, pointing at what to try next and tapping it. */
export function PointHand({ className, onDone }: { className?: string; onDone?: () => void }) {
  return (
    <svg className={cx("mb-point", className)} viewBox="-12 -24 24 36" aria-hidden="true" onAnimationEnd={onDone}>
      <g transform="scale(1.1)">{POINT}</g>
    </svg>
  );
}
