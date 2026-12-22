"use client";

import { useId, useState } from "react";
import { Select } from "@/components/ui";
import { from12Hour, to12Hour, type Period } from "@/lib/study-loop/dates";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const STEPS = Array.from({ length: 12 }, (_, i) => i * 5);
const PERIODS: Period[] = ["AM", "PM"];

/** The half of the day an hour most likely means for studying: 7 to 11 in the morning, the rest after noon. */
const likelyPeriod = (hour: number): Period => (hour >= 7 && hour <= 11 ? "AM" : "PM");

/** A required start time as hour, minutes and AM or PM. `value` is "HH:MM" in 24 hours, or "" until an hour is picked. */
export function StartTime({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const time = to12Hour(value);
  /** AM or PM as the student picked it; until then it follows the hour. */
  const [chosen, setChosen] = useState<Period | null>(time?.period ?? null);
  const minute = time?.minute ?? 0;
  // Reordering can leave a slot at an odd minute, which stays on the list so editing doesn't move it.
  const minutes = STEPS.includes(minute) ? STEPS : [...STEPS, minute].sort((a, b) => a - b);

  return (
    <div className="sb-field" role="group" aria-labelledby={`${id}-label`}>
      <span className="sb-label" id={`${id}-label`}>
        Start time
      </span>
      <div className="st-time">
        <Select
          aria-label="Hour"
          required
          placeholder="Hour"
          value={time ? String(time.hour) : ""}
          options={HOURS.map((h) => ({ value: String(h), label: String(h) }))}
          onChange={(v) => {
            const hour = Number(v);
            onChange(from12Hour({ hour, minute, period: chosen ?? likelyPeriod(hour) }));
          }}
        />
        <span className="st-time-colon" aria-hidden="true">
          :
        </span>
        <Select
          aria-label="Minutes past the hour"
          value={String(minute)}
          disabled={!time}
          options={minutes.map((m) => ({ value: String(m), label: String(m).padStart(2, "0") }))}
          onChange={(v) => time && onChange(from12Hour({ ...time, minute: Number(v) }))}
        />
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
