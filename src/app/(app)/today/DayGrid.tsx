"use client";

import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { dayTitle, monthCells, monthTitle, shiftMonth } from "@/lib/study-loop/calendar";
import type { ISODate } from "@/lib/study-loop/dates";
import type { LoadedMonth } from "./usePlanMonths";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month to pick one day of the schedule from. A dot marks the days that have slots. */
export function DayGrid({
  month,
  loaded,
  today,
  selected,
  slotsOn,
  last,
  plannedOnly,
  onMonth,
  onPick,
  onRetry,
}: {
  /** "2026-12". */
  month: string;
  loaded: LoadedMonth | undefined;
  today: ISODate;
  selected: ISODate | null;
  /** How many slots a day has, 0 while that isn't known. */
  slotsOn: (day: ISODate) => number;
  /** The last day that can be picked. */
  last: ISODate;
  /** Only days with slots can be picked. */
  plannedOnly?: boolean;
  onMonth: (month: string) => void;
  onPick: (day: ISODate) => void;
  onRetry: () => void;
}) {
  const next = shiftMonth(month, 1);
  return (
    <div className="st-daygrid" aria-busy={!loaded || undefined}>
      <div className="st-daygrid-head">
        <button type="button" className="st-daynav-arrow is-back" aria-label="Previous month" disabled={!!loaded?.data && !loaded.data.before} onClick={() => onMonth(shiftMonth(month, -1))}>
          <Icon name="chevron" size={18} />
        </button>
        <h3 aria-live="polite">{monthTitle(month)}</h3>
        <button type="button" className="st-daynav-arrow" aria-label="Next month" disabled={`${next}-01` > last} onClick={() => onMonth(next)}>
          <Icon name="chevron" size={18} />
        </button>
      </div>
      <div className="st-daygrid-days" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="st-daygrid-days">
        {monthCells(month).map((d, i) => {
          if (!d) return <span key={`pad-${i}`} />;
          const slots = slotsOn(d);
          return (
            <button
              key={d}
              type="button"
              className={cx("st-daygrid-day", d === today && "is-today", d === selected && "is-selected", slots > 0 && "has-slots")}
              data-autofocus={d === selected || undefined}
              aria-pressed={d === selected}
              aria-label={`${dayTitle(d)}${d === today ? ", today" : ""}, ${slots ? `${slots} ${slots === 1 ? "slot" : "slots"}` : "no slots"}`}
              disabled={d > last || (plannedOnly && !slots)}
              onClick={() => onPick(d)}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
      {loaded?.error && (
        <p className="st-plan-error" role="alert">
          {loaded.error}{" "}
          <button type="button" className="st-link st-daygrid-retry" onClick={onRetry}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}
