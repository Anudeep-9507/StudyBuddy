"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Closer } from "@/lib/study-loop/closer";
import type { GoalDay, GoalDays } from "@/lib/study-loop/goal-day";
import { DaySnapshot } from "./DaySnapshot";
import { StreakMoment, type Moment, type Scene } from "./StreakMoment";

export interface MomentPopupProps {
  /** The streak's moment, first. */
  streak: Moment | null;
  /** The daily goal's snapshot, after it or on its own. */
  day: { day: GoalDay; days: GoalDays } | null;
  sample: boolean;
  /** What a day gained brought them closer to. */
  closer: Closer | null;
  name: string | null;
}

/** What Buddy has to show at one time, one after the other in one pop-up. */
export function MomentPopup({ streak, day, sample, closer, name, onScene, onGoal, onDay, onClose }: MomentPopupProps & {
  onScene: (scene: Scene) => void;
  onGoal: (days: number) => Promise<boolean>;
  /** The snapshot of this day is on screen. */
  onDay: (day: GoalDay) => void;
  onClose: () => void;
}) {
  const [streakOver, setStreakOver] = useState(!streak);
  const shown = streakOver ? day?.day.day : undefined;
  const tell = useEffectEvent(() => day && onDay(day.day));
  useEffect(() => {
    if (shown) tell();
  }, [shown]);

  if (streak && !streakOver) return <StreakMoment {...streak} closer={closer} name={name} more={!!day} onScene={onScene} onGoal={onGoal} onClose={() => (day ? setStreakOver(true) : onClose())} />;
  return day && <DaySnapshot {...day} follows={!!streak} sample={sample} onClose={onClose} />;
}
