"use client";

import { Button, Card, SettingRow } from "@/components/ui";
import { muteBuddy, playPoke, useBuddyMuted } from "@/lib/buddy-sounds";
import { DEFAULT_SETTINGS, useSettings, type BuddyChat, type BuddySize } from "@/lib/preferences/settings";
import { useBuddyPreference, type BuddyPreference } from "@/lib/preferences/store";

const PRESENCE: { id: BuddyPreference; label: string }[] = [
  { id: "show", label: "Show and talk" },
  { id: "muted", label: "Show, no speech" },
  { id: "hidden", label: "Hide" },
];
const SIZES: { id: BuddySize; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];
const CHAT: { id: BuddyChat; label: string }[] = [
  { id: "quiet", label: "Quiet" },
  { id: "normal", label: "Normal" },
  { id: "chatty", label: "Chatty" },
];

/** How Buddy shows up: whether he's there at all, his size, whether he wanders, talks and reacts. */
export function BuddySettings() {
  const [presence, setPresence] = useBuddyPreference();
  const [settings, update] = useSettings();
  const silent = useBuddyMuted();
  const off = presence === "hidden";
  const isDefault =
    presence === "show" &&
    !silent &&
    settings.buddySize === DEFAULT_SETTINGS.buddySize &&
    settings.buddyRoam === DEFAULT_SETTINGS.buddyRoam &&
    settings.buddyChat === DEFAULT_SETTINGS.buddyChat &&
    settings.buddyReact === DEFAULT_SETTINGS.buddyReact &&
    settings.shareReminders === DEFAULT_SETTINGS.shareReminders;

  return (
    <Card
      className="sl-settings-wide"
      title="Buddy"
      subtitle="Your study companion. During focus he stays by the timer and keeps it short."
      action={
        !isDefault && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPresence("show");
              muteBuddy(false);
              update({
                buddySize: DEFAULT_SETTINGS.buddySize,
                buddyRoam: DEFAULT_SETTINGS.buddyRoam,
                buddyChat: DEFAULT_SETTINGS.buddyChat,
                buddyReact: DEFAULT_SETTINGS.buddyReact,
                shareReminders: DEFAULT_SETTINGS.shareReminders,
              });
            }}
          >
            Reset
          </Button>
        )
      }
    >
      <div className="sl-setting-list">
        <SettingRow label="Show Buddy" id="buddy-presence">
          <div className="sb-option-row">
            {PRESENCE.map((p) => (
              <Button key={p.id} variant="ghost" size="sm" selected={presence === p.id} onClick={() => setPresence(p.id)}>
                {p.label}
              </Button>
            ))}
          </div>
        </SettingRow>

        <SettingRow label="Size" id="buddy-size">
          <div className="sb-option-row">
            {SIZES.map((s) => (
              <Button key={s.id} variant="ghost" size="sm" disabled={off} selected={settings.buddySize === s.id} onClick={() => update({ buddySize: s.id })}>
                {s.label}
              </Button>
            ))}
          </div>
        </SettingRow>

        <SettingRow label="Moving around" hint="Stays put keeps him in one spot (by the timer on Today)." id="buddy-roam">
          <div className="sb-option-row">
            <Button variant="ghost" size="sm" disabled={off} selected={settings.buddyRoam} onClick={() => update({ buddyRoam: true })}>
              Roams the page
            </Button>
            <Button variant="ghost" size="sm" disabled={off} selected={!settings.buddyRoam} onClick={() => update({ buddyRoam: false })}>
              Stays put
            </Button>
          </div>
        </SettingRow>

        <SettingRow label="How often he talks" id="buddy-chat">
          <div className="sb-option-row">
            {CHAT.map((c) => (
              <Button
                key={c.id}
                variant="ghost"
                size="sm"
                disabled={presence !== "show"}
                selected={settings.buddyChat === c.id}
                onClick={() => update({ buddyChat: c.id })}
              >
                {c.label}
              </Button>
            ))}
          </div>
        </SettingRow>

        <SettingRow label={"Buddy\u2019s sounds"} hint="Giggles and squeaks when you poke him, and his voice in the tour and streak pop-ups. No poke sounds during focus." id="buddy-sounds">
          <div className="sb-option-row">
            <Button
              variant="ghost"
              size="sm"
              selected={!silent}
              onClick={() => {
                muteBuddy(false);
                playPoke("giggle");
              }}
            >
              On
            </Button>
            <Button variant="ghost" size="sm" selected={silent} onClick={() => muteBuddy(true)}>
              Off
            </Button>
          </div>
        </SettingRow>

        <SettingRow label="Reacts to what you do" hint="Cheers ticks and saves, comforts errors." id="buddy-react">
          <div className="sb-option-row">
            <Button variant="ghost" size="sm" disabled={off} selected={settings.buddyReact} onClick={() => update({ buddyReact: true })}>
              On
            </Button>
            <Button variant="ghost" size="sm" disabled={off} selected={!settings.buddyReact} onClick={() => update({ buddyReact: false })}>
              Off
            </Button>
          </div>
        </SettingRow>

        <SettingRow label="Sharing reminders" hint="Now and then he suggests sharing your week, inviting a friend or bookmarking StudyBuddy." id="buddy-sharing">
          <div className="sb-option-row">
            <Button variant="ghost" size="sm" selected={settings.shareReminders} onClick={() => update({ shareReminders: true })}>
              On
            </Button>
            <Button variant="ghost" size="sm" selected={!settings.shareReminders} onClick={() => update({ shareReminders: false })}>
              Off
            </Button>
          </div>
        </SettingRow>
      </div>
    </Card>
  );
}
