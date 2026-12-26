"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Modal } from "@/components/ui";
import { cx } from "@/lib/cx";
import { addDays, relativeDay, weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import { reach } from "@/lib/study-loop/reach";
import type { Routine } from "@/lib/study-loop/server/queries";
import { repeatEveryDay, repeatNextDay, stopRepeating, type Repeated } from "@/lib/study-loop/server/routine-actions";
import "./repeat-schedule.css";

type Choice = "next" | "daily";

/** "Tue 22", for a date in a sentence. */
function shortDay(d: ISODate, today: ISODate): string {
  const rel = relativeDay(d, today);
  return rel === "today" || rel === "tomorrow" ? rel : `${weekdayShort(d)} ${Number(d.slice(8))}`;
}

const slotCount = (n: number) => `${n} ${n === 1 ? "slot" : "slots"}`;

/** What to say after repeating onto the next day. */
function repeatedToast({ count, moved, replaced, noRoom }: Repeated, day: string) {
  const body = [
    count > 0 && `${slotCount(count)} copied.`,
    moved > 0 && `${moved} moved to the next free time.`,
    noRoom > 0 && `${slotCount(noRoom)} didn\u2019t fit and ${noRoom === 1 ? "was" : "were"} left out.`,
  ].filter(Boolean).join(" ");
  if (count || replaced) return { tone: "success" as const, title: `Repeated for ${day}.`, body: body || "The slots that repeat daily stay." };
  if (noRoom) return { tone: "danger" as const, title: `There\u2019s no free time left ${day === "tomorrow" ? day : `on ${day}`}.`, body };
  return { tone: "success" as const, title: "Nothing to copy.", body: `These slots are already there ${day === "tomorrow" ? day : `on ${day}`}.` };
}

/**
 * Repeats a day's schedule: once on the next day, or every day as the daily routine. Also stops the routine.
 */
export function RepeatSchedule({
  open,
  date,
  today,
  slots,
  dailySlots,
  nextDaySlots,
  routine,
  onClose,
  onRepeated,
}: {
  open: boolean;
  /** The day whose slots are repeated. */
  date: ISODate;
  today: ISODate;
  /** How many slots that day has. */
  slots: number;
  /** How many of those already repeat daily. */
  dailySlots: number;
  /** How many planned slots the next day has, when known, leaving out the ones that repeat daily: those always stay. */
  nextDaySlots: number;
  routine: Routine | null;
  onClose: () => void;
  /** After a repeat, with the day to show. */
  onRepeated: (day: ISODate) => void;
}) {
  const toaster = useToaster();
  const [choice, setChoice] = useState<Choice>("next");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const next = addDays(date, 1);
  const nextName = shortDay(next, today);
  const fromName = date === today ? "today\u2019s" : `${shortDay(date, today)}\u2019s`;
  const count = slotCount(slots);

  const close = () => {
    setError(null);
    setReplace(false);
    onClose();
  };

  const repeat = async () => {
    setBusy(true);
    setError(null);
    if (choice === "next") {
      const res = await reach(repeatNextDay(date, replace));
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      close();
      onRepeated(next);
      toaster.show(repeatedToast(res, nextName));
    } else {
      const res = await reach(repeatEveryDay(date));
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      close();
      onRepeated(addDays(today, 1));
      toaster.show({
        tone: "success",
        title: "Repeats every day from tomorrow.",
        body: "Days you already planned stay as they are.",
      });
    }
  };

  const stop = async () => {
    setConfirmStop(false);
    setBusy(true);
    setError(null);
    const res = await reach(stopRepeating());
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    close();
    toaster.show({ tone: "success", title: "Stopped repeating.", body: "Slots you already finished stay." });
  };

  return (
    <>
      <Modal open={open} title="Repeat this schedule" description={`Use ${fromName} ${count} again.`} onClose={close}>
        <div className="st-plan-form st-repeat">
          {routine && (
            <div className="st-repeat-now">
              <p>
                <strong>Repeating every day</strong>
                <span>
                  {routine.slots} {routine.slots === 1 ? "slot" : "slots"} a day, since {shortDay(routine.startsOn, today)}.
                </span>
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
              aria-checked={choice === "next"}
              className={cx("st-repeat-option", choice === "next" && "is-active")}
              onClick={() => setChoice("next")}
            >
              <span className="st-repeat-name">{date === today ? "Tomorrow" : `Next day, ${nextName}`}</span>
              <span className="st-repeat-blurb">Copy these slots to {nextName}, once.{dailySlots > 0 && " The ones that repeat daily are already there and stay put."}</span>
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
                {routine ? "Replace your daily routine with these slots" : "Make these slots your daily routine"}, from tomorrow.
                Days you already planned stay as they are.
              </span>
            </button>
          </div>

          {choice === "next" && nextDaySlots > 0 && (
            <label className="st-repeat-replace">
              <input type="checkbox" className="sb-check" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              <span>
                Replace {nextName}&rsquo;s {nextDaySlots} planned {nextDaySlots === 1 ? "slot" : "slots"}
                <span className="st-repeat-hint">Otherwise the copies fit around them. Slots that repeat daily and finished ones always stay.</span>
              </span>
            </label>
          )}

          {error && (
            <p className="st-plan-error" role="alert">
              {error}
            </p>
          )}

          <div className="st-plan-actions sb-sheet-actions">
            <Button size="sm" className="sb-sheet-main" disabled={busy || slots === 0} onClick={() => void repeat()}>
              {choice === "next" ? `Repeat for ${nextName}` : "Repeat every day"}
            </Button>
            <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={close}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
      <Dialog
        open={confirmStop}
        title="Stop repeating every day?"
        body={"Repeated slots you haven\u2019t done are deleted from tomorrow on. Today and finished slots stay."}
        cancelLabel="Keep repeating"
        confirmLabel="Stop repeating"
        tone="danger"
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => void stop()}
      />
    </>
  );
}
