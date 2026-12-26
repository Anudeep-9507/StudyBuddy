import { useAimWords } from "@/components/shell/useAimWords";
import { Dialog, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { relativeDay, type ISODate } from "@/lib/study-loop/dates";
import { playTimerSound } from "@/lib/study-loop/timer-sounds";
import "./revision-check.css";

/**
 * Asks before a revision is marked done, or not done with `undo`. The topic stands on its own line, its rounds show as
 * steps with this one lit, and one line says what happens next.
 */
export function RevisionCheck({
  topic,
  subject,
  round,
  rounds,
  undo = false,
  nextOn,
  today,
  onCancel,
  onConfirm,
}: {
  topic: string;
  subject: string | null;
  round: number;
  rounds: number;
  undo?: boolean;
  /** When the topic comes back once this round is done. Null when it doesn't. */
  nextOn: ISODate | null;
  today: ISODate;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // Rounds are done in order, so every one before this is done and every one after is still to come.
  const w = useAimWords();
  const steps = Array.from({ length: Math.max(rounds, round) }, (_, i) => i + 1);
  const after = undo
    ? "It goes back to being due."
    : nextOn
      ? `Comes back ${relativeDay(nextOn, today)}.`
      : round >= rounds
        ? `This is the last one. After it, the ${w.topic.one} is mastered.`
        : `It counts as ${w.review.done} today.`;
  return (
    <Dialog
      open
      title={undo ? `Undo this ${w.review.one}?` : "Done with this one?"}
      cancelLabel={undo ? "Keep it done" : "Not yet"}
      confirmLabel={undo ? "Undo it" : "Yes, it\u2019s done"}
      onCancel={onCancel}
      onConfirm={() => {
        if (!undo) playTimerSound("tick");
        onConfirm();
      }}
    >
      <div className="rc">
        {subject && <span className="rc-subject">{subject}</span>}
        <strong className="rc-topic">{topic}</strong>
        <div className="rc-steps" aria-hidden="true">
          {steps.map((n) => (
            <span key={n} className={cx("rc-step", n < round && "is-done", n === round && "is-this")}>
              {n < round ? <Icon name="check" size={14} /> : n}
            </span>
          ))}
        </div>
        <span className="rc-count">
          Revision {round} of {steps.length}
        </span>
      </div>
      <p className="rc-after">
        <Icon name={undo ? "restart" : nextOn ? "calendar" : "circle-check"} size={16} />
        {after}
      </p>
    </Dialog>
  );
}
