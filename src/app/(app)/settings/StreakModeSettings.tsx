"use client";

import { useState } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import "@/components/streak/streak.css";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card, Icon, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { clockTime, localDate } from "@/lib/study-loop/dates";
import { examDay } from "@/lib/study-loop/exam";
import { dayMinutes, goalWaits, monthLater, STREAK_DAY_MINUTES, type Streak, type StreakMode } from "@/lib/study-loop/streak";
import { saveStreakMode, useStreak } from "@/lib/study-loop/streak-store";

/**
 * What a day needs for the streak: 30 minutes or the daily goal. Once set it stays for a month, which the database
 * holds to (set_streak_mode in the streak_mode migration), so the dialog says until when before anything is saved.
 */
export function StreakModeSettings({ initial }: { initial: Streak }) {
  const viewer = useViewer();
  const toaster = useToaster();
  const streak = useStreak()?.streak ?? initial;
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<StreakMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timeZone = viewer.timezone || "UTC";
  const goal = formatMinutes(viewer.dailyGoalMinutes);
  const now = streak.mode ?? "minutes";
  const set = streak.nextMode ?? now;
  const until = streak.modeLockedUntil ? new Date(streak.modeLockedUntil) : null;
  const begun = streak.todaySeconds > 0 || streak.counting;
  const value = picked ?? set;

  const close = () => {
    setEditing(false);
    setPicked(null);
    setError(null);
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    const res = await saveStreakMode(value);
    setBusy(false);
    if (res === "failed") {
      setError("That didn\u2019t save. Check your connection and try again.");
      return;
    }
    close();
    if (res === "locked") toaster.show({ tone: "info", title: "Your streak mode was already set", body: "It stays for a month from then." });
    else toaster.show({ tone: "success", title: value === "goal" ? "Your streak now follows your daily goal" : `Your streak now takes ${STREAK_DAY_MINUTES} min a day`, body: begun ? "It starts tomorrow. Today stays as it was." : undefined });
  };

  const words = { minutes: `${STREAK_DAY_MINUTES} min of study a day keeps your streak alive.`, goal: `Studying as long as your daily goal, ${goal}, keeps your streak alive.` };
  return (
    <Card
      title="Streak mode"
      subtitle={
        streak.nextMode
          ? `From tomorrow: ${words[set].charAt(0).toLowerCase()}${words[set].slice(1)} Today still takes ${formatMinutes(dayMinutes(streak))}.`
          : `${words[set]}${goalWaits(streak, viewer.dailyGoalMinutes) ? ` Today still takes ${formatMinutes(dayMinutes(streak))}.` : ""}`
      }
      action={
        !until && (
          <Button variant="soft" size="sm" aria-haspopup="dialog" onClick={() => setEditing(true)}>
            Change
          </Button>
        )
      }
    >
      {until && (
        <p className="sl-locked">
          <Icon name="lock" size={14} />
          Set for a month. You can change it from {examDay(localDate(until, timeZone), streak.today)}, {clockTime(until, timeZone)}. It stays on until you do.
        </p>
      )}
      <Modal open={editing} title="Choose your streak mode" description="What a day needs to count for your streak." size="sm" onClose={close}>
        <form
          className="sl-goal-form"
          aria-label="Choose your streak mode"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="sg-choices" role="radiogroup" aria-label="Streak mode">
            <ModeChoice mode="minutes" title={`${STREAK_DAY_MINUTES} min a day`} hint="The same every day" value={value} onPick={setPicked} />
            <ModeChoice mode="goal" title="Daily goal" hint={`${goal} a day now`} value={value} onPick={setPicked} />
          </div>
          <p className="sl-goal-note">
            Time in a study room counts, with your own timer or the room&rsquo;s. {value === "goal" ? `You can change today\u2019s goal until you start studying. After that, a new goal starts tomorrow. It never takes less than ${STREAK_DAY_MINUTES} min.` : "Your daily goal makes no difference to your streak."}
          </p>
          {value !== set && (
            <p className="sl-locked" role="status">
              <Icon name="lock" size={14} />
              You can&rsquo;t change this again until {examDay(monthLater(streak.today), streak.today)}. After that it stays on until you do. {begun ? "You\u2019ve studied today, so it starts tomorrow." : "It counts from today."}
            </p>
          )}
          {error && (
            <p role="alert" className="sl-goal-error">
              {error}
            </p>
          )}
          <div className="sl-goal-actions sb-sheet-actions">
            <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy || value === set}>
              {busy ? "Saving\u2026" : "Set for a month"}
            </Button>
            <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

function ModeChoice({ mode, title, hint, value, onPick }: { mode: StreakMode; title: string; hint: string; value: StreakMode; onPick: (mode: StreakMode) => void }) {
  return (
    <label className="sg-choice">
      <input type="radio" name="streak-mode" checked={value === mode} onChange={() => onPick(mode)} />
      <span className="sl-mode-name">{title}</span>
      <small>{hint}</small>
      <span className="sg-check">
        <Icon name="check" size={14} />
      </span>
    </label>
  );
}
