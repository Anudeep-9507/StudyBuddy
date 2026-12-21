"use client";

import { Plus, X } from "lucide-react";
import { cx } from "@/lib/cx";
import { MAX_DAY, MAX_INTERVALS, nextIntervalDay, SCHEDULE_PRESETS, type SchedulePresetId } from "@/lib/study-loop/revision-schedule";

export type ScheduleChoice = SchedulePresetId | "custom";

/**
 * The revision schedule for topics being added: Balanced (recommended), Intensive, or Custom intervals. Shown every
 * time topics are added, with the subject's last choice picked. Days count from the day a topic is added.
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
    <div className="rv-sched-options" role="radiogroup" aria-label="Revision schedule">
      {SCHEDULE_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={choice === p.id}
          className={cx("rv-sched-option", choice === p.id && "is-active")}
          onClick={() => onChoice(p.id)}
        >
          <span className="rv-sched-head">
            <span className="rv-sched-name">{p.name}</span>
            {p.recommended && <span className="rv-sched-tag">Recommended</span>}
          </span>
          <span className="rv-sched-blurb">{p.blurb}</span>
          <span className="rv-sched-days">
            {p.days.map((d) => (
              <span key={d} className="rv-sched-day">
                Day {d}
              </span>
            ))}
          </span>
        </button>
      ))}

      <div className={cx("rv-sched-option", choice === "custom" && "is-active")}>
        <button type="button" role="radio" aria-checked={choice === "custom"} className="rv-sched-custom-pick" onClick={() => onChoice("custom")}>
          <span className="rv-sched-head">
            <span className="rv-sched-name">Custom</span>
          </span>
          <span className="rv-sched-blurb">Create your own revision intervals.</span>
        </button>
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
      </div>
    </div>
  );
}
