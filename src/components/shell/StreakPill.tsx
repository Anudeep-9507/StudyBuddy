"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GoalTrack } from "@/components/streak/GoalChoices";
import { FreezeSlots, StreakWeek } from "@/components/streak/StreakParts";
import { OutsideNote } from "@/components/rooms/OutsideNote";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { useSheetDrag } from "@/lib/phone";
import { useRoom } from "@/lib/rooms/store";
import { useServerClock } from "@/lib/study-loop/clock";
import { useSharedFocus } from "@/lib/study-loop/focus-store";
import { dayMinutes, freezeLine, justFrozen, justGranted, MAX_FREEZES, minutesToGo, nextRead, studiedToday, type Streak } from "@/lib/study-loop/streak";
import { currentGoal, needsGoal } from "@/lib/study-loop/streak-goal";
import { pickStreakGoal, publishStreak, readStreak, useStreak } from "@/lib/study-loop/streak-store";
import { StreakFlame } from "./StreakFlame";
import { useDismiss } from "./useDismiss";

/**
 * The streak in the top bar: the days, the freezes, and a panel with the week, today's minutes and how it works. It
 * also keeps the streak current while the app is open: every five minutes, when today should be done, and when the
 * focus timer, the room's timer or the student's status there changes.
 */
export function StreakPill({ initial }: { initial: Streak | null }) {
  const read = useStreak();
  const streak = read?.streak ?? initial;
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useDismiss(open, wrap, button, () => setOpen(false));

  useEffect(() => {
    if (initial) publishStreak(initial);
  }, [initial]);

  useEffect(() => {
    const id = window.setTimeout(() => void readStreak(), nextRead(read?.streak ?? null));
    return () => window.clearTimeout(id);
  }, [read]);

  useEffect(() => {
    // A sleeping laptop stops the clock, so coming back to the tab reads at once.
    const back = () => document.visibilityState === "visible" && void readStreak();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, []);

  // What is counting may just have changed. The change is saved first, so this waits a moment.
  const focus = useSharedFocus();
  const { room, mine } = useRoom();
  const doing = `${focus?.id} ${focus?.timer.pausedAt} ${focus?.timer.pausedMs} ${room?.id} ${room?.timer.version} ${mine}`;
  const before = useRef(doing);
  useEffect(() => {
    if (before.current === doing) return;
    before.current = doing;
    const id = window.setTimeout(() => void readStreak(), 1500);
    return () => window.clearTimeout(id);
  }, [doing]);

  if (!streak) return null;
  return (
    <div className="sb-streak" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={cx("sb-streak-pill", streak.todayDone && "is-done")}
        aria-label={`${streakDays(streak.streak)} streak, ${streak.freezes} ${streak.freezes === 1 ? "freeze" : "freezes"}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
      >
        <StreakFlame />
        {streak.streak}
        <span className="sb-streak-words">{streak.streak === 1 ? "day" : "days"}</span>
        <span className="sb-streak-freezes">
          <Icon name="snowflake" size={14} />
          {streak.freezes}
        </span>
      </button>
      {open && <div className="sb-notice-scrim" aria-hidden="true" onClick={() => setOpen(false)} />}
      {open && <StreakPanel id={panelId} streak={streak} at={read?.at ?? null} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** "0 days", "1 day", "12 days". */
function streakDays(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

function StreakPanel({ id, streak, at, onClose }: { id: string; streak: Streak; at: number | null; onClose: () => void }) {
  const panel = useRef<HTMLElement>(null);
  const drag = useSheetDrag(panel, onClose);
  const now = useServerClock();
  const studied = studiedToday(streak, at ?? 0, at === null || now === null ? 0 : now);
  const togo = minutesToGo(streak, studied);
  const need = dayMinutes(streak);
  const minutes = streak.todayDone ? Math.floor(studied / 60) : need - togo;
  const frozen = justFrozen(streak.days);
  const goal = currentGoal(streak);
  const pick = () => {
    onClose();
    pickStreakGoal();
  };

  return (
    <section ref={panel} id={id} className="sb-notice-panel sb-streak-panel" aria-label="Your streak">
      <h2 className="sb-notice-heading" {...drag}>
        {streakDays(streak.streak)}
      </h2>
      <StreakWeek streak={streak} />

      <div className="sb-streak-today">
        <p>
          <strong>{streak.todayDone ? "Today is done" : `${formatMinutes(togo)} to go today`}</strong>
          <span>{streak.todayDone ? `${formatMinutes(minutes)} studied` : need < 60 ? `${minutes} of ${need} min` : `${formatMinutes(minutes)} of ${formatMinutes(need)}`}</span>
        </p>
        <div className="sb-streak-bar" role="progressbar" aria-label="Today\u2019s study for the streak" aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(minutes, need)}>
          <i style={{ width: `${streak.todayDone ? 100 : Math.min(100, (studied / 60 / need) * 100)}%` }} />
        </div>
      </div>

      <OutsideNote />

      {(goal || needsGoal(streak)) && (
        <div className="sb-streak-goal">
          <p>
            <strong>{goal ? `Goal: ${goal.days} days` : "No streak goal yet"}</strong>
            {!goal && (
              <button type="button" className="sb-streak-pick" onClick={pick}>
                Pick one
              </button>
            )}
          </p>
          {goal && <GoalTrack streak={streak.streak} goal={goal.days} />}
        </div>
      )}

      <div className="sb-streak-stock">
        <FreezeSlots held={streak.freezes} />
        <p>
          <strong>
            {streak.freezes} of {MAX_FREEZES} freezes
          </strong>
          <span>{freezeLine(streak)}</span>
        </p>
      </div>
      {!frozen && justGranted(streak.days) && <p className="sb-streak-saved">You came so close to your goal yesterday that Buddy kept your streak.</p>}
      {frozen > 0 && (
        <p className="sb-streak-saved">
          {frozen === 1 ? "You missed yesterday, and a freeze kept your streak." : `You missed ${frozen} days, and freezes kept your streak.`}
        </p>
      )}

      <p className="sb-streak-how">
        {streak.mode === "goal" ? `Studying as long as your daily goal keeps it going. That\u2019s ${formatMinutes(need)} today` : `${formatMinutes(need)} of study a day keeps it going`}, in a study room. Starting your timer seats you in one. Breaks don&rsquo;t count. A missed day uses a freeze.
      </p>
      <dl className="sb-streak-stats">
        <div>
          <dt>Longest streak</dt>
          <dd>
            {streak.longest} {streak.longest === 1 ? "day" : "days"}
          </dd>
        </div>
        <div>
          <dt>Days completed</dt>
          <dd>{streak.totalDays}</dd>
        </div>
      </dl>
    </section>
  );
}
