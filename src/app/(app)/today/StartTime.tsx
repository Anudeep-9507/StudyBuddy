"use client";

import { useId, useState } from "react";
import { from12Hour, to12Hour, type Period } from "@/lib/study-loop/dates";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const STEPS = Array.from({ length: 12 }, (_, i) => i * 5);
const PERIODS: Period[] = ["AM", "PM"];

/** The half of the day an hour most likely means for studying: 7 to 11 in the morning, the rest after noon. */
const likelyPeriod = (hour: number): Period => (hour >= 7 && hour <= 11 ? "AM" : "PM");

/** A start time as hour, minutes and AM or PM. `value` is "HH:MM" in 24 hours, or "" for no time. */
export function StartTime({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const time = to12Hour(value);
  /** AM or PM as the student picked it; until then it follows the hour. */
  const [chosen, setChosen] = useState<Period | null>(time?.period ?? null);
  const minute = time?.minute ?? 0;
  // Reordering can leave a block at an odd minute, which stays on the list so editing doesn't move it.
  const minutes = STEPS.includes(minute) ? STEPS : [...STEPS, minute].sort((a, b) => a - b);

  return (
    <div className="sb-field" role="group" aria-labelledby={`${id}-label`}>
      <span className="sb-label" id={`${id}-label`}>
        Start time (optional)
      </span>
      <div className="st-time">
        <select
          className="sb-input"
          aria-label="Hour"
          value={time?.hour ?? ""}
          onChange={(e) => {
            const hour = Number(e.target.value);
            onChange(hour ? from12Hour({ hour, minute, period: chosen ?? likelyPeriod(hour) }) : "");
          }}
        >
          <option value="">Hour</option>
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="st-time-colon" aria-hidden="true">
          :
        </span>
        <select
          className="sb-input"
          aria-label="Minutes past the hour"
          value={minute}
          disabled={!time}
          onChange={(e) => time && onChange(from12Hour({ ...time, minute: Number(e.target.value) }))}
        >
          {minutes.map((m) => (
            <option key={m} value={m}>
              {String(m).padStart(2, "0")}
            </option>
          ))}
        </select>
        <div className="st-time-period" role="group" aria-label="AM or PM">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={(time?.period ?? chosen) === p}
              onClick={() => {
                setChosen(p);
                if (time) onChange(from12Hour({ ...time, period: p }));
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
