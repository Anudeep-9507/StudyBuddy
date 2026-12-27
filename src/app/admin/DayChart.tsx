import type { CSSProperties } from "react";
import { cx } from "@/lib/cx";
import { dayName } from "@/lib/admin/format";

/** One bar a day for 30 days. The tallest bar wears its number, the others show theirs when pointed at or focused. */
export function DayChart({ title, days, say }: { title: string; days: { day: string; value: number }[]; say: (value: number) => string }) {
  const max = Math.max(...days.map((d) => d.value));
  const peak = days.findIndex((d) => d.value === max);
  const last = days.length - 1;
  return (
    <section className="st-card ad-chart" aria-label={title}>
      <h2 className="st-card-title">{title}</h2>
      {max === 0 ? (
        <p className="ad-none">Nothing in the last 30 days.</p>
      ) : (
        <>
          <ol className="ad-bars">
            {days.map((d, i) => (
              <li key={d.day} tabIndex={0} className={cx(i < 5 && "is-start", i > last - 5 && "is-end")} style={{ "--h": d.value / max } as CSSProperties}>
                <span className={cx("ad-fill", !d.value && "is-none")} />
                {i === peak && <span className="ad-peak" aria-hidden="true">{say(d.value)}</span>}
                <span className="ad-tip">
                  <strong>{say(d.value)}</strong> {dayName(d.day)}
                </span>
              </li>
            ))}
          </ol>
          <p className="ad-axis" aria-hidden="true">
            <span>{dayName(days[0].day)}</span>
            <span>Today</span>
          </p>
        </>
      )}
    </section>
  );
}
