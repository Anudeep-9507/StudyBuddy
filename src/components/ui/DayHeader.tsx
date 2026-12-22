import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { Beads, type Bead } from "./Beads";
import { Icon, type IconName } from "./Icon";

export type DayStatus = "on-track" | "behind" | "done" | "not-started";

const DAY_STATUS: Record<DayStatus, { word: string; icon: IconName; cls: string }> = {
  "on-track": { word: "On track", icon: "check", cls: "ok" },
  behind: { word: "Behind plan", icon: "clock", cls: "behind" },
  done: { word: "Goal done", icon: "check", cls: "ok" },
  "not-started": { word: "Not started", icon: "clock", cls: "idle" },
};

/** The dashboard's opening: date, greeting and today's commitment as one editorial sentence. One per screen, Today only. */
export interface DayHeaderProps {
  date: string;
  greeting: string;
  goalMinutes: number;
  doneMinutes: number;
  status?: DayStatus;
  /** Shown as a small caption, never as the headline. */
  streak?: number;
  /** Your own sentence; otherwise one is composed from the numbers. */
  sentence?: ReactNode;
  className?: string;
}

export function DayHeader({ date, greeting, goalMinutes, doneMinutes, status, streak, sentence, className }: DayHeaderProps) {
  const goal = goalMinutes || 0;
  const done = doneMinutes || 0;
  const st: DayStatus = status ?? (done >= goal && goal ? "done" : "on-track");
  const s = DAY_STATUS[st];
  const hours = Math.max(1, Math.ceil(goal / 60));
  const beads: Bead[] = Array.from({ length: hours }, (_, i) => {
    const f = Math.max(0, Math.min(1, (done - i * 60) / 60));
    return { state: f >= 1 ? "done" : f > 0 ? "part" : "empty", fill: f, wide: true };
  });

  let line = sentence;
  if (!line) {
    if (st === "done") line = <>Today&rsquo;s <strong>{formatMinutes(goal)}</strong> is done. Anything more is a bonus.</>;
    else if (st === "not-started")
      line = <>Today you&rsquo;ve promised <strong>{formatMinutes(goal)}</strong>. Your first session is ready when you are.</>;
    else if (st === "behind")
      line = (
        <>
          <strong>{formatMinutes(done)}</strong> of today&rsquo;s <strong>{formatMinutes(goal)}</strong> so far. One more
          session gets you back on plan.
        </>
      );
    else
      line = (
        <>
          You&rsquo;ve done <strong>{formatMinutes(done)}</strong> of today&rsquo;s <strong>{formatMinutes(goal)}</strong>.{" "}
          <mark className="sb-mark">You&rsquo;re on track.</mark>
        </>
      );
  }

  return (
    <header className={cx("sb-day", className)}>
      <p className="sb-eyebrow">{date}</p>
      <h1 className="sb-day-greeting">{greeting}</h1>
      <p className="sb-day-sentence">{line}</p>
      <div className="sb-day-meta">
        <span className="sb-day-commit" role="img" aria-label={`${formatMinutes(done)} of ${formatMinutes(goal)} done`}>
          <Beads items={beads} size="lg" />
        </span>
        <span className={`sb-status sb-status-${s.cls}`}>
          <Icon name={s.icon} size={14} />
          {s.word}
        </span>
        {streak != null && (
          <span className="sb-day-streak">
            <Icon name="flame" size={14} />
            {streak}-day streak
          </span>
        )}
      </div>
    </header>
  );
}
