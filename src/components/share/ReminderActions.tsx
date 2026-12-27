"use client";

import { emitBuddy } from "@/components/buddy/buddyBus";
import { useViewer } from "@/components/shell/ViewerProvider";
import { Button } from "@/components/ui/Button";
import { markTurnedDown } from "@/lib/share/reminders";
import { openShare, readLog, sayReminder, writeLog, type Reminder } from "@/lib/share/store";
import { NO_AGAIN, NO_LINES } from "./reminder-lines";

/** What the two buttons of a reminder do, wherever it is shown. */
export function useReminderAnswer({ kind, sample }: Reminder) {
  const { id: user } = useViewer();
  return {
    yes: () => openShare({ kind }),
    no: () => {
      sayReminder(null);
      const log = readLog(user);
      if (!sample) writeLog(user, markTurnedDown(log, kind, log.lastVisit ?? ""));
      emitBuddy("reminder-no", { say: log.passed >= 2 ? NO_AGAIN : NO_LINES[log.shown % NO_LINES.length], target: null });
    },
  };
}

/** The two buttons in Buddy's bubble. */
export function ReminderActions({ reminder }: { reminder: Reminder }) {
  const { yes, no } = useReminderAnswer(reminder);
  return (
    <span className="sl-toast-actions">
      <Button size="sm" onClick={yes}>
        {reminder.yes}
      </Button>
      <Button size="sm" variant="ghost" onClick={no}>
        Not now
      </Button>
    </span>
  );
}
