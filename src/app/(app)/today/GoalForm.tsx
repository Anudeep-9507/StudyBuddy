"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui";

export type GoalScope = "today" | "usual";

/** Sets today's goal, for today only or as the usual goal from today on. It can be set once a day. */
export function GoalForm({
  minutes,
  busy,
  error,
  onSave,
  onCancel,
}: {
  minutes: number;
  busy: boolean;
  error: string | null;
  onSave: (minutes: number, scope: GoalScope) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [hours, setHours] = useState(String(Math.floor(minutes / 60)));
  const [rest, setRest] = useState(String(minutes % 60));
  const [scope, setScope] = useState<GoalScope>("today");
  const total = Math.round(Number(hours) || 0) * 60 + Math.round(Number(rest) || 0);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(total, scope);
  };

  return (
    <form className="st-plan-form st-goal-form" onSubmit={submit} aria-label={"Set today\u2019s goal"}>
      <div className="st-plan-row is-two">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-h`}>
            Hours
          </label>
          <input id={`${id}-h`} className="sb-input" type="number" inputMode="numeric" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-m`}>
            Minutes
          </label>
          <input id={`${id}-m`} className="sb-input" type="number" inputMode="numeric" min={0} max={59} value={rest} onChange={(e) => setRest(e.target.value)} />
        </div>
      </div>
      <div className="st-plan-kinds" role="group" aria-label="When this goal applies">
        {(
          [
            ["today", "Just today"],
            ["usual", "Every day"],
          ] as const
        ).map(([s, label]) => (
          <button
            key={s}
            type="button"
            className={scope === s ? "st-btn st-btn-h8 st-btn-primary" : "st-btn st-btn-h8 st-btn-quiet"}
            aria-pressed={scope === s}
            onClick={() => setScope(s)}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="st-plan-error">
          {error}
        </p>
      )}
      <div className="st-plan-actions sb-sheet-actions">
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy || total < 1 || total > 1440}>
          Set goal
        </Button>
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
