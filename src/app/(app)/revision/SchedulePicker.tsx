"use client";

import { Plus, X } from "lucide-react";
import { cx } from "@/lib/cx";
import { MAX_DAY, MAX_INTERVALS, nextIntervalDay, SCHEDULE_PRESETS, type SchedulePresetId } from "@/lib/study-loop/revision-schedule";

export type ScheduleChoice = SchedulePresetId | "custom";

const OPTIONS: { id: ScheduleChoice; name: string; recommended?: boolean; days?: readonly number[] }[] = [
  ...SCHEDULE_PRESETS.map((p) => ({ id: p.id, name: p.name, recommended: p.recommended, days: p.days })),
  { id: "custom", name: "Custom" },
];

/**
 * The revision schedule for topics being added: Balanced (recommended) and Intensive with their days as badges, or
 * Custom, whose intervals are edited below. Days count from the day a topic is added.
 */
export function SchedulePicker({
  choice,
  custom,
  onChoice,
  onCustom,
}: {
  choice: ScheduleChoice;
  custom: (number | null)[];
  onChoice: (c: ScheduleChoice) => void;
  onCustom: (days: (number | null)[]) => void;
}) {
  const setDay = (i: number, raw: string) => onCustom(custom.map((d, j) => (j === i ? (raw === "" ? null : Number(raw)) : d)));

  return (
    <>
      <div className="rv-sched-options" role="radiogroup" aria-label="Revision schedule">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={choice === o.id}
            title={SCHEDULE_PRESETS.find((p) => p.id === o.id)?.blurb ?? "Create your own revision intervals."}
            className={cx("rv-sched-option", choice === o.id && "is-active")}
            onClick={() => onChoice(o.id)}
          >
            <span className="rv-sched-head">
              {o.name}
              {o.recommended && <span className="rv-sched-tag">Recommended</span>}
            </span>
            {o.days && (
              <span className="rv-sched-days">
                {o.days.map((d) => (
                  <span key={d} className="rv-sched-day">
                    Day {d}
                  </span>
                ))}
              </span>
            )}
          </button>
        ))}
      </div>

      {choice === "custom" && (
        <div className="rv-sched-custom">
          {custom.map((d, i) => (
            <span key={i} className="rv-sched-interval">
              <label>
                <span className="rv-sched-interval-label">Day</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_DAY}
                  value={d ?? ""}
                  aria-label={`Revision ${i + 1}: day`}
                  onChange={(e) => setDay(i, e.target.value)}
                  className="rv-field rv-sched-input"
                />
              </label>
              <button
                type="button"
                className="rv-sched-remove"
                aria-label={`Remove revision ${i + 1}`}
                disabled={custom.length === 1}
                onClick={() => onCustom(custom.filter((_, j) => j !== i))}
              >
                <X aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="rv-sched-add"
            disabled={custom.length >= MAX_INTERVALS}
            onClick={() => onCustom([...custom, nextIntervalDay(custom)])}
          >
            <Plus aria-hidden="true" />
            Add interval
          </button>
        </div>
      )}
    </>
  );
}
