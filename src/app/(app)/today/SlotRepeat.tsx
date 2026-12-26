"use client";

import { useState } from "react";
import { Button, Dialog, Modal } from "@/components/ui";
import { cx } from "@/lib/cx";
import type { AgendaEntry } from "@/lib/study-loop/today";
import "./repeat-schedule.css";

type Choice = "next" | "daily";

/**
 * Repeats one slot: once on the next day, or every day. A slot that already repeats daily can stop repeating here.
 * The same look as "Repeat this schedule", for a single slot.
 */
export function SlotRepeat({
  slot,
  nextDay,
  busy,
  error,
  onNextDay,
  onDaily,
  onStopDaily,
  onClose,
}: {
  /** The slot to repeat, or null when closed. */
  slot: AgendaEntry | null;
  /** "tomorrow" or "Tue 29", the day after the slot's. */
  nextDay: string;
  busy: boolean;
  error: string | null;
  onNextDay: (slot: AgendaEntry) => void;
  onDaily: (slot: AgendaEntry) => void;
  onStopDaily: (slot: AgendaEntry) => void;
  onClose: () => void;
}) {
  const daily = !!slot?.planItem.repeatsDaily;
  const [choice, setChoice] = useState<Choice>("next");
  const [confirmStop, setConfirmStop] = useState(false);
  const pick: Choice = daily ? "next" : choice;

  return (
    <>
      <Modal open={!!slot} title={slot ? `Repeat \u201c${slot.title}\u201d` : "Repeat slot"} description={"Use this slot again, at the same time when it\u2019s free."} onClose={onClose}>
        {slot && (
          <div className="st-plan-form st-repeat">
            {daily && (
              <div className="st-repeat-now">
                <p>
                  <strong>Repeating every day</strong>
                  <span>It&rsquo;s already on every day after this one.</span>
                </p>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmStop(true)}>
                  Stop repeating
                </Button>
              </div>
            )}

            <div className="st-repeat-options" role="radiogroup" aria-label="Repeat on">
              <button
                type="button"
                role="radio"
                aria-checked={pick === "next"}
                className={cx("st-repeat-option", pick === "next" && "is-active")}
                onClick={() => setChoice("next")}
              >
                <span className="st-repeat-name">{nextDay === "tomorrow" ? "Tomorrow" : `Next day, ${nextDay}`}</span>
                <span className="st-repeat-blurb">Copy this slot to {nextDay}, once. If its time is taken there, it goes to the next free time.</span>
              </button>
              {!daily && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={pick === "daily"}
                  className={cx("st-repeat-option", pick === "daily" && "is-active")}
                  onClick={() => setChoice("daily")}
                >
                  <span className="st-repeat-name">Every day</span>
                  <span className="st-repeat-blurb">This slot comes back every day after this one, until you stop it.</span>
                </button>
              )}
            </div>

            {error && (
              <p className="st-plan-error" role="alert">
                {error}
              </p>
            )}

            <div className="st-plan-actions sb-sheet-actions">
              <Button size="sm" className="sb-sheet-main" disabled={busy} onClick={() => (pick === "next" ? onNextDay(slot) : onDaily(slot))}>
                {pick === "next" ? `Repeat for ${nextDay}` : "Repeat every day"}
              </Button>
              <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <Dialog
        open={confirmStop && !!slot}
        title="Stop repeating this slot?"
        body={"Its copies on later days that you haven\u2019t done are deleted. This day\u2019s slot stays."}
        cancelLabel="Keep repeating"
        confirmLabel="Stop repeating"
        tone="danger"
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => {
          setConfirmStop(false);
          if (slot) onStopDaily(slot);
        }}
      />
    </>
  );
}
