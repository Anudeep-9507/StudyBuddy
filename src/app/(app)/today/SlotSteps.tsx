import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { stepWindow, type AgendaEntry } from "@/lib/study-loop/today";

type StepState = NonNullable<AgendaEntry["status"]>;

const STATE_WORD: Record<StepState, string> = {
  done: "done",
  now: "running now",
  next: "up next",
  planned: "planned",
  skipped: "skipped",
};

/** The narrowest a step gets, the gap between steps, and the room "+2 more" takes, in pixels. */
const STEP = 36;
const GAP = 6;
const MORE = 68;

/**
 * Today's slots as numbered steps, one per slot, with the one that Start runs named underneath. A step opens its
 * slot, the running one fills up as it goes, and slots without room wait behind "+2 more".
 */
export function SlotSteps({
  agenda,
  runningId,
  onBreak,
  progress,
  minutesLeft,
  onOpen,
}: {
  agenda: readonly AgendaEntry[];
  runningId: string | null;
  onBreak: boolean;
  /** How much of the running slot's focus time is done, 0 to 1. */
  progress: number;
  minutesLeft: number;
  onOpen: (id: string) => void;
}) {
  const done = agenda.filter((a) => a.status === "done").length;
  const running = agenda.find((a) => a.id === runningId);
  // While a slot runs the button starts nothing, so only that one is lit.
  const next = running ? undefined : agenda.find((a) => a.status === "next");
  const stateOf = (a: AgendaEntry): StepState => (a === running ? "now" : a === next ? "next" : a.status === "next" || a.status === "now" ? "planned" : (a.status ?? "planned"));

  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const room = (px: number) => Math.floor((px + GAP) / (STEP + GAP));
  const folds = agenda.length > room(width);
  const inTurn = Math.max(0, agenda.findIndex((a) => a === (running ?? next)));
  const { from, to } = folds && !all ? stepWindow(agenda.length, room(width - MORE - GAP), inTurn) : { from: 0, to: agenda.length };
  const hidden = agenda.length - (to - from);
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className="st-steps" ref={box}>
      <div className="st-steps-head">
        <h2 className="st-steps-title">Today&rsquo;s slots</h2>
        {agenda.length > 0 && (
          <span>
            {done} of {agenda.length} done
          </span>
        )}
      </div>
      {agenda.length ? (
        <>
          <ol className={cx("st-steps-row", all && "is-all")}>
            {agenda.slice(from, to).map((a, n) => {
              const i = from + n;
              const state = stateOf(a);
              const about = [a.title, a.time, a.duration].filter(Boolean).join(", ");
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className={cx("st-step", `is-${state}`)}
                    aria-haspopup="dialog"
                    aria-label={`Slot ${i + 1}: ${about}, ${STATE_WORD[state]}${state === "now" ? `, ${percent}% done` : ""}`}
                    title={about}
                    onClick={() => onOpen(a.id)}
                  >
                    {state === "now" && <span className="st-step-fill" style={{ width: `${percent}%` }} aria-hidden="true" />}
                    {state === "done" ? <Icon name="check" size={14} /> : <span className="st-step-n">{i + 1}</span>}
                  </button>
                </li>
              );
            })}
            {folds && (
              <li className="st-steps-more">
                <button type="button" className="st-step is-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                  {all ? "Less" : `+${hidden} more`}
                </button>
              </li>
            )}
          </ol>
          <p className="st-steps-note">
            {running ? (
              <>
                {onBreak ? "On a break from" : "Now"} <strong>{running.title}</strong>, {minutesLeft < 1 ? "under a minute" : formatMinutes(minutesLeft)} left
              </>
            ) : next ? (
              <>
                Next <strong>{next.title}</strong>
                {next.time && ` at ${next.time}`}
              </>
            ) : (
              "All done for today."
            )}
          </p>
        </>
      ) : (
        <p className="st-steps-note">A slot is one study session: a subject and how long.</p>
      )}
    </div>
  );
}
