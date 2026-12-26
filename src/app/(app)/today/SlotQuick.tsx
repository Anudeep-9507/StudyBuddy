"use client";

import { Icon } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import type { AgendaEntry } from "@/lib/study-loop/today";

/** How much − and + change a slot's length, and the shortest and longest a slot can be. */
export const LENGTH_STEP = 10;
export const MIN_LENGTH = 10;
export const MAX_LENGTH = 720;
/** Breaks are short, so they change in smaller steps. */
export const BREAK_STEP = 5;
/** How much − and + change this slot by, which is also the shortest it gets. */
export const stepOf = (slot: AgendaEntry) => (slot.kind === "break" ? { step: BREAK_STEP, min: BREAK_STEP } : { step: LENGTH_STEP, min: MIN_LENGTH });

function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

/**
 * A planned slot's everyday changes, right on its row: a little shorter or longer, repeat, delete. A mandatory slot on
 * its own day can only get longer or be repeated.
 */
export function SlotQuick({
  slot,
  minutes,
  locked,
  busy,
  onResize,
  onRepeat,
  onDelete,
}: {
  slot: AgendaEntry;
  minutes: number;
  /** Mandatory on its own day: no shorter, no deleting. */
  locked: boolean;
  busy: boolean;
  onResize: (by: number) => void;
  onRepeat: () => void;
  onDelete: () => void;
}) {
  const name = slot.title;
  const { step, min } = stepOf(slot);
  return (
    <div className="st-slot-quick" role="group" aria-label={`Change ${name}`} aria-busy={busy || undefined}>
      <span className="st-slot-len">
        <button
          type="button"
          className="st-quick-btn"
          aria-label={`${step} minutes shorter`}
          data-tip={locked ? "Mandatory today: can\u2019t be shorter" : `${step} min shorter`}
          disabled={busy || locked || minutes - step < min}
          onClick={() => onResize(-step)}
        >
          <Icon name="minus" size={14} />
        </button>
        <span className="st-slot-len-v" aria-live="polite">
          {shortMinutes(minutes)}
        </span>
        <button
          type="button"
          className="st-quick-btn"
          aria-label={`${step} minutes longer`}
          data-tip={`${step} min longer`}
          disabled={busy || minutes + step > MAX_LENGTH}
          onClick={() => onResize(step)}
        >
          <Icon name="plus" size={14} />
        </button>
      </span>
      <button
        type="button"
        className={`st-quick-btn${slot.planItem.repeatsDaily ? " is-daily" : ""}`}
        aria-haspopup="dialog"
        aria-label={`Repeat ${name}${slot.planItem.repeatsDaily ? ", repeats daily" : ""}`}
        data-tip={slot.planItem.repeatsDaily ? "Repeats daily" : "Repeat"}
        disabled={busy}
        onClick={onRepeat}
      >
        <Icon name="repeat" size={14} />
      </button>
      {!locked && (
        <button type="button" className="st-quick-btn is-danger" aria-haspopup="dialog" aria-label={`Delete ${name}`} data-tip="Delete" disabled={busy} onClick={onDelete}>
          <Icon name="trash" size={14} />
        </button>
      )}
    </div>
  );
}
