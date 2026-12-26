"use client";

import { Button, Card, SettingRow } from "@/components/ui";
import { useNotificationPermission } from "@/lib/preferences/notices";
import { SLOT_REMINDERS, useSettings } from "@/lib/preferences/settings";

const reminderLabel = (m: number | null) => (m === null ? "Off" : m === 0 ? "At the start" : `${m} min before`);

/** Alerts from the browser: whether they may show, and when one comes before a slot. How the alarm sounds is in SoundSettings. */
export function NotificationSettings() {
  const [settings, update] = useSettings();
  const [permission, askPermission] = useNotificationPermission();
  return (
    <Card title="Notifications" subtitle="Alerts that reach you outside this page.">
      <div className="sl-setting-list">
        <SettingRow label="Browser alerts" hint="So you hear from StudyBuddy while you use another tab." id="alarm-notify">
          {permission === "granted" ? (
            <span className="sb-hint">On for this browser</span>
          ) : permission === "denied" ? (
            <span className="sb-hint">{"Blocked. Allow them in your browser\u2019s site settings."}</span>
          ) : permission === "unsupported" ? (
            <span className="sb-hint">Not available in this browser</span>
          ) : (
            <Button variant="soft" size="sm" onClick={askPermission}>
              Allow alerts
            </Button>
          )}
        </SettingRow>

        <SettingRow label="Slot reminders" hint="A browser alert when a planned slot is about to start." id="alarm-slots">
          <div className="sb-option-row">
            {SLOT_REMINDERS.map((m) => (
              <Button key={String(m)} variant="ghost" size="sm" selected={settings.slotReminder === m} onClick={() => update({ slotReminder: m })}>
                {reminderLabel(m)}
              </Button>
            ))}
          </div>
        </SettingRow>
      </div>
    </Card>
  );
}
