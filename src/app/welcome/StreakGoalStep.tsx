import { GoalChoices, GoalWhen } from "@/components/streak/GoalChoices";
import { STREAK_GOALS } from "@/lib/onboarding/plan";
import type { ISODate } from "@/lib/study-loop/dates";

/** The first streak goal. The app asks for the next one when it is reached. */
export function StreakGoalStep({ value, today, onPick }: { value: number | undefined; today: ISODate; onPick: (days: number) => void }) {
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        Pick your first streak goal
      </h1>
      <p className="ob-lead">How many days in a row do you want to reach? When you get there, we pick the next one.</p>
      <GoalChoices options={STREAK_GOALS} value={value} onPick={onPick} />
      <GoalWhen goal={value} streak={{ streak: 0, todayDone: false, today }} />
    </>
  );
}
