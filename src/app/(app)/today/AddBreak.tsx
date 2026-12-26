"use client";

import { useId, useRef, useState } from "react";
import { Modal, Select } from "@/components/ui";
import { MAX_BREAK_MINUTES, isBreakLength } from "@/lib/study-loop/timer";
import { Question } from "./SlotForm";

/** The list's last choice: a break the student names. */
const OTHER = "other";
/** Kinds of break. The value is what the break is called on the schedule. */
const KINDS = [
  { value: "Break", label: "Just a break" },
  { value: "Walk", label: "Walk" },
  { value: "Stretch", label: "Stretch" },
  { value: "Snack", label: "Snack" },
  { value: "Meal", label: "Meal" },
  { value: "Nap", label: "Nap" },
  { value: OTHER, label: "Something else" },
];

/** One-tap lengths. Any other goes in through Custom. */
const LENGTHS = [5, 10, 15, 30];

/**
 * Adds a break with one tap on its length. Where it goes is worked out already (see breakPlace), and its kind is
 * "Just a break" until another is picked.
 */
export function AddBreak({
  place,
  busy,
  error,
  onAdd,
  onClose,
}: {
  /** Where it goes, in words, or null when closed. */
  place: string | null;
  busy: boolean;
  error: string | null;
  onAdd: (minutes: number, title: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={place !== null} title="Add a break" description={place ?? undefined} size="sm" onClose={onClose}>
      <BreakForm busy={busy} error={error} onAdd={onAdd} />
    </Modal>
  );
}

/** The modal's own part, so its answers start over each time it opens. */
function BreakForm({ busy, error, onAdd }: { busy: boolean; error: string | null; onAdd: (minutes: number, title: string) => void }) {
  const id = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("Break");
  const [name, setName] = useState("");
  /** A length was tapped before the break had a name. */
  const [unnamed, setUnnamed] = useState(false);
  const add = (minutes: number) => {
    const title = kind === OTHER ? name.trim() : kind;
    if (title) return onAdd(minutes, title);
    setUnnamed(true);
    nameField.current?.focus();
  };

  return (
    <div className="st-plan-form">
      <Question label="What kind of break?">
        <Select
          aria-label="Kind of break"
          value={kind}
          options={KINDS}
          onChange={(v) => {
            setKind(v);
            setUnnamed(false);
          }}
        />
      </Question>
      {kind === OTHER && (
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-name`}>
            Name
          </label>
          <input
            ref={nameField}
            id={`${id}-name`}
            className="sb-input"
            value={name}
            maxLength={200}
            autoFocus
            aria-required="true"
            aria-invalid={unnamed || undefined}
            aria-describedby={unnamed ? `${id}-unnamed` : undefined}
            placeholder="Like Chai or Call a friend"
            onChange={(e) => {
              setName(e.target.value);
              setUnnamed(false);
            }}
          />
          {unnamed && (
            <p id={`${id}-unnamed`} role="alert" className="st-plan-error">
              Give the break a name first.
            </p>
          )}
        </div>
      )}
      <Question label="How long a break?">
        <div className="st-break-lengths" aria-busy={busy || undefined}>
          {LENGTHS.map((m) => (
            <button key={m} type="button" aria-label={`Add a ${m} minute break`} disabled={busy} onClick={() => add(m)}>
              <strong>{m}</strong>
              <span>min</span>
            </button>
          ))}
          <CustomLength busy={busy} onAdd={add} />
        </div>
      </Question>
      {error && (
        <p role="alert" className="st-plan-error">
          {error}
        </p>
      )}
    </div>
  );
}

/** "Custom" turns into a field for any other length. It starts over each time the modal opens. */
function CustomLength({ busy, onAdd }: { busy: boolean; onAdd: (minutes: number) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("20");
  const minutes = text.trim() === "" ? NaN : Number(text);
  const ok = isBreakLength(minutes);

  if (!open) {
    return (
      <button type="button" className="st-break-custom" disabled={busy} onClick={() => setOpen(true)}>
        Custom
      </button>
    );
  }
  return (
    <form
      className="st-break-own"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) onAdd(minutes);
      }}
    >
      <label>
        <input
          type="number"
          inputMode="numeric"
          aria-label="Break length in minutes"
          aria-describedby="st-break-range"
          aria-invalid={!ok}
          min={1}
          max={MAX_BREAK_MINUTES}
          step={1}
          autoFocus
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
        />
        <span aria-hidden="true">min</span>
      </label>
      <button type="submit" disabled={!ok || busy}>
        Add break
      </button>
      <p id="st-break-range" className={ok ? "sr-only" : undefined}>
        Any whole number from 1 to {MAX_BREAK_MINUTES}.
      </p>
    </form>
  );
}
