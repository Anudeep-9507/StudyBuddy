"use client";

import { useId, useState, type FormEvent } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card, Icon, Modal, type IconName } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { reach } from "@/lib/study-loop/reach";
import { setDailyGoal } from "@/lib/study-loop/server/plan-actions";
import { dayBegun, dayMinutes, goalWaits, MIN_GOAL_MINUTES, STREAK_DAY_MINUTES } from "@/lib/study-loop/streak";
import { readStreak, useStreak } from "@/lib/study-loop/streak-store";

/**
 * The daily goal. It starts as the one picked in the welcome questions and is locked on Today; it changes only here. A new
 * one counts from today, also when some of today is done. With the daily goal as the streak mode that stops
 * once today is started: a new one then starts tomorrow, or someone could lower it to save the streak. Days that are over
 * keep the goal they had.
 */
export function GoalSettings() {
  const viewer = useViewer();
  const toaster = useToaster();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const goal = viewer.dailyGoalMinutes;
  const streak = useStreak()?.streak;
  const follows = streak?.mode === "goal";
  const waits = follows && dayBegun(streak);
  const today = streak && goalWaits(streak, goal) ? formatMinutes(dayMinutes(streak)) : null;

  const save = async (minutes: number) => {
    setBusy(true);
    setError(null);
    const res = await reach(setDailyGoal(minutes));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditing(false);
    // What the streak says about today and tomorrow.
    void readStreak();
    toaster.show({
      tone: "success",
      title: `Your daily goal is ${res.tomorrow ? `${formatMinutes(minutes)} from tomorrow` : `now ${formatMinutes(minutes)}`}.`,
      body: res.tomorrow ? "You\u2019ve already started today, so today keeps its goal." : "It counts for today too.",
    });
  };

  return (
    <Card
      title="Daily goal"
      subtitle={today ? `${formatMinutes(goal)} of focus a day from tomorrow. Today stays at ${today}.` : `${formatMinutes(goal)} of focus a day.`}
      action={
        <Button variant="soft" size="sm" aria-haspopup="dialog" onClick={() => {
          // Studying may have started since the last read.
          void readStreak();
          setEditing(true);
        }}>
          Change
        </Button>
      }
    >
      {follows && !today && (
        <p className="sl-locked">
          <Icon name={waits ? "lock" : "clock"} size={14} />
          {waits ? "You\u2019ve started today, so a new goal starts tomorrow." : "You can still change today\u2019s goal, until you start studying."}
        </p>
      )}
      <Modal
        open={editing}
        title="Change your daily goal"
        description={`How much focus time you aim for each day.${follows ? "" : " The new goal counts right away, today included."}`}
        size="sm"
        onClose={() => {
          setEditing(false);
          setError(null);
        }}
      >
        {editing && (
          <GoalForm
            minutes={goal}
            when={!follows ? null : waits ? { icon: "lock", title: "This one starts tomorrow", body: `You\u2019ve already started today, so today stays at ${formatMinutes(dayMinutes(streak))}.` } : { icon: "clock", title: "Counts from today", body: "You haven\u2019t started yet. Once you start studying, a new goal waits until tomorrow." }}
            busy={busy}
            error={error}
            onSave={(m) => void save(m)}
            onCancel={() => {
              setEditing(false);
              setError(null);
            }}
          />
        )}
      </Modal>
    </Card>
  );
}

function GoalForm({
  minutes,
  when,
  busy,
  error,
  onSave,
  onCancel,
}: {
  minutes: number;
  /** When the new goal counts, for whoever has a streak that follows it. */
  when: { icon: IconName; title: string; body: string } | null;
  busy: boolean;
  error: string | null;
  onSave: (minutes: number) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [hours, setHours] = useState(String(Math.floor(minutes / 60)));
  const [rest, setRest] = useState(String(minutes % 60));
  const total = Math.round(Number(hours) || 0) * 60 + Math.round(Number(rest) || 0);
  const streak = useStreak()?.streak;
  const follows = (streak?.nextMode ?? streak?.mode) === "goal";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(total);
  };

  return (
    <form className="sl-goal-form" onSubmit={submit} aria-label="Change your daily goal">
      {when && (
        <div className="sl-when" role="status">
          <Icon name={when.icon} size={18} />
          <p>
            <strong>{when.title}</strong>
            {when.body}
          </p>
        </div>
      )}
      <div className="sl-goal-row">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-h`}>
            Hours
          </label>
          <input id={`${id}-h`} className="sb-input" type="number" inputMode="numeric" min={0} max={24} value={hours} aria-describedby={`${id}-min`} onChange={(e) => setHours(e.target.value)} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-m`}>
            Minutes
          </label>
          <input id={`${id}-m`} className="sb-input" type="number" inputMode="numeric" min={0} max={59} value={rest} aria-describedby={`${id}-min`} onChange={(e) => setRest(e.target.value)} />
        </div>
      </div>
      <p id={`${id}-min`} className="sl-goal-note">
        {total < MIN_GOAL_MINUTES ? (
          <strong className="sl-goal-error">A daily goal is at least {MIN_GOAL_MINUTES} min.</strong>
        ) : follows ? (
          `At least ${MIN_GOAL_MINUTES} min. Your streak mode is your daily goal, so your streak will take ${formatMinutes(total)} of study a day.`
        ) : (
          `At least ${MIN_GOAL_MINUTES} min. Your streak doesn\u2019t depend on your goal. It takes ${STREAK_DAY_MINUTES} min of study a day.`
        )}
      </p>
      {error && (
        <p role="alert" className="sl-goal-error">
          {error}
        </p>
      )}
      <div className="sl-goal-actions sb-sheet-actions">
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy || total < MIN_GOAL_MINUTES || total > 1440}>
          {when?.icon === "lock" ? "Save for tomorrow" : "Save goal"}
        </Button>
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
