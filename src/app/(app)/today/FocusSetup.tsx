"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import type { Technique } from "@/lib/study-loop/timer";

export interface FocusSetupValue {
  subjectId: string | null;
  topicId: string | null;
  technique: Technique;
  /** Focus minutes for a custom timer. */
  minutes: number;
}

/**
 * The panel under the focus slab for changing the subject and topic (without stopping the clock) and, before a
 * session starts, picking Pomodoro, a custom timer or a stopwatch.
 */
export function FocusSetup({
  choices,
  value,
  running,
  onSave,
  onCancel,
}: {
  choices: FocusChoice[];
  value: FocusSetupValue;
  running: boolean;
  onSave: (v: FocusSetupValue) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [v, setV] = useState(value);
  const subject = choices.find((c) => c.id === v.subjectId);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...v, minutes: Math.min(240, Math.max(1, Math.round(v.minutes) || 25)) });
  };

  return (
    <form className="sl-setup" onSubmit={submit} aria-label="Session setup">
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-s`}>
          Subject
        </label>
        <select
          id={`${id}-s`}
          className="sb-input"
          value={v.subjectId ?? ""}
          onChange={(e) => setV({ ...v, subjectId: e.target.value || null, topicId: null })}
        >
          <option value="">No subject</option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-t`}>
          Topic
        </label>
        <select
          id={`${id}-t`}
          className="sb-input"
          value={v.topicId ?? ""}
          disabled={!subject?.topics.length}
          onChange={(e) => setV({ ...v, topicId: e.target.value || null })}
        >
          <option value="">{subject?.topics.length ? "No topic" : "No topics in this subject"}</option>
          {subject?.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {!running && (
        <fieldset className="sl-setup-technique">
          <legend className="sb-label">Timer</legend>
          {(
            [
              ["pomodoro", "Pomodoro 25 / 5"],
              ["custom", "Custom"],
              ["stopwatch", "Stopwatch"],
            ] as const
          ).map(([t, label]) => (
            <Button key={t} size="sm" variant="ghost" selected={v.technique === t} onClick={() => setV({ ...v, technique: t })}>
              {label}
            </Button>
          ))}
          {v.technique === "custom" && (
            <label className="sl-setup-minutes">
              <input
                className="sb-input"
                type="number"
                min={1}
                max={240}
                value={v.minutes}
                onChange={(e) => setV({ ...v, minutes: Number(e.target.value) })}
                aria-label="Focus minutes"
              />
              <span className="sb-hint">min</span>
            </label>
          )}
        </fieldset>
      )}
      <div className="sl-editor-actions">
        <Button type="submit" variant="soft">
          {running ? "Save" : "Use this"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
