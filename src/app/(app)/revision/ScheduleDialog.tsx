"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { cx } from "@/lib/cx";
import {
  MAX_DAY,
  MAX_INTERVALS,
  nextIntervalDay,
  SCHEDULE_PRESETS,
  scheduleError,
  type SchedulePresetId,
} from "@/lib/study-loop/revision-schedule";

type Choice = SchedulePresetId | "custom";

/**
 * Asked once per subject, the first time one of its topics is added to revision: Balanced (recommended),
 * Intensive, or Custom intervals. Days count from the day a topic is added.
 */
export function ScheduleDialog({
  subject,
  saving,
  onConfirm,
  onCancel,
}: {
  subject: string;
  saving: boolean;
  onConfirm: (days: number[]) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const [choice, setChoice] = useState<Choice>("balanced");
  const [custom, setCustom] = useState<(number | null)[]>([1, 3, 7]);
  const [touched, setTouched] = useState(false);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const days = choice === "custom" ? custom : [...(SCHEDULE_PRESETS.find((p) => p.id === choice)?.days ?? [])];
  const problem = scheduleError(days);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem || saving) return;
    onConfirm(days as number[]);
  };

  const setDay = (i: number, raw: string) => {
    const n = raw === "" ? null : Number(raw);
    setCustom((c) => c.map((d, j) => (j === i ? n : d)));
  };

  return (
    <div className="sb-scrim" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <form className="sb-dialog rv-sched" role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit}>
        <h2 id={titleId} className="sb-dialog-title">
          Set a revision schedule
        </h2>
        <p className="sb-dialog-body">
          How should <strong>{subject}</strong> topics come back for revision? Days count from the day you add a topic.
        </p>

        <div className="rv-sched-options" role="radiogroup" aria-label="Revision schedule">
          {SCHEDULE_PRESETS.map((p, i) => (
            <button
              key={p.id}
              ref={i === 0 ? firstRef : undefined}
              type="button"
              role="radio"
              aria-checked={choice === p.id}
              className={cx("rv-sched-option", choice === p.id && "is-active")}
              onClick={() => setChoice(p.id)}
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
            <button
              type="button"
              role="radio"
              aria-checked={choice === "custom"}
              className="rv-sched-custom-pick"
              onClick={() => setChoice("custom")}
            >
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
                      onClick={() => setCustom((c) => c.filter((_, j) => j !== i))}
                    >
                      <X aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  className="rv-sched-add"
                  disabled={custom.length >= MAX_INTERVALS}
                  onClick={() => setCustom((c) => [...c, nextIntervalDay(c)])}
                >
                  <Plus aria-hidden="true" />
                  Add interval
                </button>
              </div>
            )}
          </div>
        </div>

        {touched && problem && (
          <p className="rv-sched-error" role="alert">
            {problem}
          </p>
        )}

        <div className="sb-dialog-actions">
          <button type="button" className="rv-cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="rv-save" disabled={saving}>
            {saving ? "Adding\u2026" : "Save and add"}
          </button>
        </div>
      </form>
    </div>
  );
}
