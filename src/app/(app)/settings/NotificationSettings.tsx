"use client";

import { Button, Card, SettingRow } from "@/components/ui";
import { useCanFloat } from "@/lib/study-loop/floating-window";
import { useNotificationPermission } from "@/lib/preferences/notices";
import { MIN_FLOATING_OPACITY, SLOT_REMINDERS, useSettings } from "@/lib/preferences/settings";

const reminderLabel = (m: number | null) => (m === null ? "Off" : m === 0 ? "At the start" : `${m} min before`);

/** What reaches the student outside this page: browser alerts, when one comes before a slot, and the floating timer. How the alarm sounds is in SoundSettings. */
export function NotificationSettings() {
  const [settings, update] = useSettings();
  const [permission, askPermission] = useNotificationPermission();
  const canFloat = useCanFloat();
  const opacity = Math.round(settings.floatingOpacity * 100);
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

        <SettingRow label="Floating timer" hint="A small timer on top of other sites and apps. It opens when you start a slot, and any click in StudyBuddy brings it back while the timer runs." id="floating-timer">
          {canFloat ? (
            <div className="sb-option-row">
              <Button variant="ghost" size="sm" selected={settings.floatingTimer} onClick={() => update({ floatingTimer: true })}>
                On
              </Button>
              <Button variant="ghost" size="sm" selected={!settings.floatingTimer} onClick={() => update({ floatingTimer: false })}>
                Off
              </Button>
            </div>
          ) : (
            <span className="sb-hint">Needs Chrome, Edge or Firefox on a computer. Here the time shows in the tab&rsquo;s name.</span>
          )}
        </SettingRow>

        {canFloat && settings.floatingTimer && (
          <SettingRow
            label="Floating timer opacity"
            hint={"Below 100%, the timer fades until you point at it. Its window stays solid, because browsers don\u2019t allow see-through ones."}
            id="floating-opacity"
          >
            <div className="sl-range">
              <input
                type="range"
                min={MIN_FLOATING_OPACITY * 100}
                max={100}
                step={10}
                value={opacity}
                aria-labelledby="floating-opacity"
                aria-valuetext={`${opacity}%`}
                onChange={(e) => update({ floatingOpacity: Number(e.target.value) / 100 })}
              />
              <span className="sl-range-value">{opacity}%</span>
            </div>
          </SettingRow>
        )}
      </div>
    </Card>
  );
}
