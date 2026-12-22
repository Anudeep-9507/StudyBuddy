"use client";

import { useId, useRef, useState } from "react";
import { Select, type SelectOption } from "@/components/ui";
import { from12Hour, parseTypedTime, to12Hour, type Period } from "@/lib/study-loop/dates";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const STEPS = Array.from({ length: 12 }, (_, i) => i * 5);
const PERIODS: Period[] = ["AM", "PM"];

/** The half of the day an hour most likely means for studying: 7 to 11 in the morning, the rest after noon. */
const likelyPeriod = (hour: number): Period => (hour >= 7 && hour <= 11 ? "AM" : "PM");

/** A required start time as hour, minutes and AM or PM, typed or picked. A whole time ("7:35 pm") can be typed in the hour. `value` is "HH:MM" in 24 hours, or "" until an hour is picked. */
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
        <TimePart
          label="Hour"
          required
          placeholder="Hour"
          value={time ? String(time.hour) : ""}
          options={HOURS.map((h) => ({ value: String(h), label: String(h) }))}
          invalid="Type a time like 7 or 7:35 PM."
          onType={(text) => {
            const typed = parseTypedTime(text);
            if (!typed) return false;
            const { hour, period } = typed;
            if (period) setChosen(period);
            onChange(from12Hour({ hour, minute: typed.minute ?? minute, period: period ?? chosen ?? likelyPeriod(hour) }));
            return true;
          }}
        />
        <span className="st-time-colon" aria-hidden="true">
          :
        </span>
        <TimePart
          label="Minutes past the hour"
          value={String(minute).padStart(2, "0")}
          disabled={!time}
          options={minutes.map((m) => String(m).padStart(2, "0")).map((m) => ({ value: m, label: m }))}
          invalid="Type minutes from 0 to 59."
          onType={(text) => {
            if (!time || !/^\d{1,2}$/.test(text.trim()) || Number(text) > 59) return false;
            onChange(from12Hour({ ...time, minute: Number(text) }));
            return true;
          }}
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

/** One half of the time: a field to type in, with the usual choices behind its arrow. */
function TimePart({
  label,
  value,
  options,
  placeholder,
  required,
  disabled,
  invalid,
  onType,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  /** What the form says when the typed text can't be read. */
  invalid: string;
  /** Takes typed or picked text. False when it can't be read. */
  onType: (text: string) => boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  /** What is being typed. It stays after the field is left if it can't be read, so the form can point at it. */
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={`st-time-part${disabled ? " is-disabled" : ""}`}>
      <input
        ref={input}
        aria-label={label}
        autoComplete="off"
        maxLength={8}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        value={draft ?? value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          e.target.setCustomValidity(!text || onType(text) ? "" : invalid);
        }}
        onBlur={(e) => e.target.validity.valid && setDraft(null)}
      />
      <Select
        aria-label={`${label}, pick from a list`}
        value={value}
        disabled={disabled}
        options={options}
        onChange={(v) => {
          setDraft(null);
          input.current?.setCustomValidity("");
          onType(v);
        }}
      />
    </div>
  );
}
