import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { shownTime, stepWindow, type AgendaEntry } from "@/lib/study-loop/today";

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
 * Today's slots as numbered steps, one per slot; a break shows a cup and takes no number. A step opens its slot, the running one fills up as it goes, and
 * slots without room wait behind "+2 more".
 */
export function SlotSteps({
  agenda,
  runningId,
  progress,
  onOpen,
}: {
  agenda: readonly AgendaEntry[];
  runningId: string | null;
  /** How much of the running slot's focus time is done, 0 to 1. */
  progress: number;
  onOpen: (id: string) => void;
}) {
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
  /** The slot's number in the day, counting study slots only. */
  const numberOf = (a: AgendaEntry) => agenda.slice(0, agenda.indexOf(a) + 1).filter((x) => x.kind !== "break").length;
  const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <div className="st-steps" ref={box}>
      <div className="st-steps-head">
        <h2 className="st-steps-title">Today&rsquo;s slots</h2>
      </div>
      {agenda.length ? (
        <>
          <ol className={cx("st-steps-row", all && "is-all")}>
            {agenda.slice(from, to).map((a) => {
              const isBreak = a.kind === "break";
              const state = stateOf(a);
              const about = [a.title, shownTime(a), a.duration].filter(Boolean).join(", ");
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className={cx("st-step", `is-${state}`, isBreak && "is-rest")}
                    aria-haspopup="dialog"
                    aria-label={`${isBreak ? "Break slot" : `Slot ${numberOf(a)}`}: ${about}, ${STATE_WORD[state]}${state === "now" ? `, ${percent}% done` : ""}`}
                    title={about}
                    onClick={() => onOpen(a.id)}
                  >
                    {state === "now" && <span className="st-step-fill" style={{ width: `${percent}%` }} aria-hidden="true" />}
                    {state === "done" ? <Icon name="check" size={14} /> : isBreak ? <Icon name="coffee" size={14} className="st-step-n" /> : <span className="st-step-n">{numberOf(a)}</span>}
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
          {!running && !next && <p className="st-steps-note">All done for today.</p>}
        </>
      ) : (
        <p className="st-steps-note">A slot is one study session: a subject and how long.</p>
      )}
    </div>
  );
}
