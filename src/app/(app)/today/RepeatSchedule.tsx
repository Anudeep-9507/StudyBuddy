"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Modal } from "@/components/ui";
import { cx } from "@/lib/cx";
import { addDays, relativeDay, weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import type { Routine } from "@/lib/study-loop/server/queries";
import { repeatEveryDay, repeatNextDay, stopRepeating } from "@/lib/study-loop/server/routine-actions";
import "./repeat-schedule.css";

type Choice = "next" | "daily";

/** "Tue 22", for a date in a sentence. */
function shortDay(d: ISODate, today: ISODate): string {
  const rel = relativeDay(d, today);
  return rel === "today" || rel === "tomorrow" ? rel : `${weekdayShort(d)} ${Number(d.slice(8))}`;
}

/**
 * Repeats a day's schedule: once on the next day, or every day as the daily routine. Also stops the routine.
 */
export function RepeatSchedule({
  open,
  date,
  today,
  blocks,
  nextDayBlocks,
  routine,
  onClose,
  onRepeated,
}: {
  open: boolean;
  /** The day whose blocks are repeated. */
  date: ISODate;
  today: ISODate;
  /** How many blocks that day has. */
  blocks: number;
  /** How many blocks the next day already has, when known. */
  nextDayBlocks: number;
  routine: Routine | null;
  onClose: () => void;
  /** After a repeat, with the day to show. */
  onRepeated: (day: ISODate) => void;
}) {
  const toaster = useToaster();
  const [choice, setChoice] = useState<Choice>("next");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const next = addDays(date, 1);
  const nextName = shortDay(next, today);
  const fromName = date === today ? "today\u2019s" : `${shortDay(date, today)}\u2019s`;
  const count = `${blocks} ${blocks === 1 ? "block" : "blocks"}`;

  const close = () => {
    setError(null);
    setReplace(false);
    onClose();
  };

  const repeat = async () => {
    setBusy(true);
    setError(null);
    const res = choice === "next" ? await repeatNextDay(date, replace) : await repeatEveryDay(date);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    close();
    if (choice === "next") {
      onRepeated(next);
      toaster.show({ tone: "success", title: `Repeated for ${nextName}.`, body: `${count} copied.` });
    } else {
      onRepeated(addDays(today, 1));
      toaster.show({
        tone: "success",
        title: "Repeats every day from tomorrow.",
        body: "Days you already planned stay as they are.",
      });
    }
  };

  const stop = async () => {
    setBusy(true);
    setError(null);
    const res = await stopRepeating();
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    close();
    toaster.show({ tone: "success", title: "Stopped repeating.", body: "Blocks you already finished stay." });
  };

  return (
    <Modal open={open} title="Repeat this schedule" description={`Use ${fromName} ${count} again.`} onClose={close}>
      <div className="st-plan-form st-repeat">
        {routine && (
          <div className="st-repeat-now">
            <p>
              <strong>Repeating every day</strong>
              <span>
                {routine.blocks} {routine.blocks === 1 ? "block" : "blocks"} a day, since {shortDay(routine.startsOn, today)}.
              </span>
            </p>
            <Button size="sm" variant="danger" disabled={busy} onClick={() => void stop()}>
              Stop repeating
            </Button>
          </div>
        )}

        <div className="st-repeat-options" role="radiogroup" aria-label="Repeat on">
          <button
            type="button"
            role="radio"
            aria-checked={choice === "next"}
            className={cx("st-repeat-option", choice === "next" && "is-active")}
            onClick={() => setChoice("next")}
          >
            <span className="st-repeat-name">{date === today ? "Tomorrow" : `Next day, ${nextName}`}</span>
            <span className="st-repeat-blurb">Copy these blocks to {nextName}, once.</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={choice === "daily"}
            className={cx("st-repeat-option", choice === "daily" && "is-active")}
            onClick={() => setChoice("daily")}
          >
            <span className="st-repeat-name">Every day</span>
            <span className="st-repeat-blurb">
              {routine ? "Replace your daily routine with these blocks" : "Make these blocks your daily routine"}, from tomorrow.
              Days you already planned stay as they are.
            </span>
          </button>
        </div>

        {choice === "next" && nextDayBlocks > 0 && (
          <label className="st-repeat-replace">
            <input type="checkbox" className="sb-check" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            <span>
              Replace {nextName}&rsquo;s {nextDayBlocks} planned {nextDayBlocks === 1 ? "block" : "blocks"}
              <span className="st-repeat-hint">Otherwise the copies go after them. Finished blocks always stay.</span>
            </span>
          </label>
        )}

        {error && (
          <p className="st-plan-error" role="alert">
            {error}
          </p>
        )}

        <div className="st-plan-actions">
          <Button size="sm" disabled={busy || blocks === 0} onClick={() => void repeat()}>
            {choice === "next" ? `Repeat for ${nextName}` : "Repeat every day"}
          </Button>
          <Button size="sm" variant="ghost" onClick={close}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
