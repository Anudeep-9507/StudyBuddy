"use client";

import { Buddy } from "@/components/buddy/Buddy";
import { Button, Icon, Modal } from "@/components/ui";
import { useBuddyPreference } from "@/lib/preferences/store";
import type { Reminder } from "@/lib/share/store";
import { REMINDER } from "./reminder-lines";
import { ReminderActions, useReminderAnswer } from "./ReminderActions";
import "./share.css";

/** A reminder outside Buddy's bubble: a small card in the corner, or a window in the middle. Closing either lets it go. */
export function ReminderPopup({ reminder, onClose }: { reminder: Reminder; onClose: () => void }) {
  return reminder.look === "window" ? <Middle reminder={reminder} onClose={onClose} /> : <Corner reminder={reminder} onClose={onClose} />;
}

function Source({ source }: Pick<Reminder, "source">) {
  return source ? (
    <a className="sh-source" href={source.href} target="_blank" rel="noopener noreferrer">
      {source.name}
    </a>
  ) : null;
}

function Corner({ reminder, onClose }: { reminder: Reminder; onClose: () => void }) {
  const { act, icon, title } = REMINDER[reminder.kind];
  const [pref] = useBuddyPreference();
  return (
    <aside className="sh-corner" aria-label={title}>
      {pref === "hidden" ? (
        <span className="sh-step-icon">
          <Icon name={icon} size={18} />
        </span>
      ) : (
        <Buddy size={64} mood="happy" action={act} />
      )}
      <div className="sh-corner-text" role="status">
        <p className="sh-corner-title">{title}</p>
        <p>{reminder.text}</p>
        <Source source={reminder.source} />
        <ReminderActions reminder={reminder} />
      </div>
      <button type="button" className="sb-toast-close" aria-label="Close" onClick={onClose}>
        <Icon name="x" size={16} />
      </button>
    </aside>
  );
}

function Middle({ reminder, onClose }: { reminder: Reminder; onClose: () => void }) {
  const { act, title, body } = REMINDER[reminder.kind];
  const { yes, no } = useReminderAnswer(reminder);
  return (
    <Modal open className="sh-modal sh-remind" size="sm" title={title} description={body} onClose={onClose}>
      <div className="sh-form">
        <div className="sh-buddy">
          <p className="sh-says">{reminder.text}</p>
          <Buddy size={120} mood="happy" action={act} />
          <Source source={reminder.source} />
        </div>
        <div className="sh-actions sb-sheet-actions">
          <Button fullWidth data-autofocus className="sb-sheet-main" onClick={yes}>
            {reminder.yes}
          </Button>
          <Button fullWidth variant="ghost" onClick={no}>
            Not now
          </Button>
        </div>
      </div>
    </Modal>
  );
}
