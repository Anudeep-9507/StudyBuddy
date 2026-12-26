import { cx } from "@/lib/cx";

/**
 * The streak's flame: small in the top bar, big in Buddy's streak moments. It dances and throws sparks, and holds
 * still when the student prefers less motion. `out` is a day not studied yet: grey and still.
 */
export function StreakFlame({ size = 22, out }: { size?: number; out?: boolean }) {
  return (
    <svg className={cx("sb-flame", out && "is-out")} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        className="sb-flame-outer"
        d="M12.4 1.8c.5 3.3-1 5.1-2.7 7C8 10.6 6 12.5 6 15.7A6.2 6.2 0 0 0 12.2 22a6.2 6.2 0 0 0 6.3-6.3c0-2.6-1.2-4.7-2.5-6.3-.3 1.5-.9 2.5-1.9 3.2.4-4.3-.3-8.2-1.7-10.8Z"
      />
      <path
        className="sb-flame-inner"
        d="M12.3 12.6c.1 1.7-.7 2.4-1.5 3.2-.6.6-1.1 1.2-1.1 2.2a2.6 2.6 0 0 0 5.2 0c0-2.1-1.3-3.9-2.6-5.4Z"
      />
      <circle className="sb-ember" cx="8.5" cy="8" r="1.3" />
      <circle className="sb-ember" cx="15.5" cy="7" r="1.1" />
      <circle className="sb-ember" cx="12" cy="4" r="1" />
    </svg>
  );
}
