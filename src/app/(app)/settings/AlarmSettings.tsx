"use client";

import { Pause, Play, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button, Card, Dialog } from "@/components/ui";
import { deleteAlarmSound, MAX_SOUND_BYTES, saveAlarmSound } from "@/lib/preferences/alarm-sound";
import { useNotificationPermission } from "@/lib/preferences/notices";
import { ALARM_LENGTHS, SLOT_REMINDERS, useSettings, type AlarmSound } from "@/lib/preferences/settings";
import { ringAlarm, stopAlarm } from "@/lib/study-loop/alarm";
import { SettingRow } from "./SettingRow";

const SOUNDS: { id: Exclude<AlarmSound, "custom">; label: string }[] = [
  { id: "bell", label: "Bell" },
  { id: "digital", label: "Digital" },
  { id: "chime", label: "Soft chime" },
];
const PREVIEW_SECONDS = 4;
const reminderLabel = (m: number | null) => (m === null ? "Off" : m === 0 ? "At the start" : `${m} min before`);
const lengthLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

/** Focus mode's alarm: which sound, how long it rings, how loud, and background notifications. */
export function AlarmSettings() {
  const [settings, update] = useSettings();
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [permission, askPermission] = useNotificationPermission();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!previewing) return;
    const t = setTimeout(() => setPreviewing(false), PREVIEW_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [previewing]);
  useEffect(() => () => stopAlarm(), []);

  const preview = (sound: AlarmSound = settings.alarmSound, volume = settings.alarmVolume) => {
    ringAlarm({ seconds: PREVIEW_SECONDS, sound, volume });
    setPreviewing(true);
  };
  const togglePreview = () => {
    if (previewing) {
      stopAlarm();
      setPreviewing(false);
    } else preview();
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/")) return setError("Pick an audio file, like an MP3, WAV or M4A.");
    if (file.size > MAX_SOUND_BYTES) return setError("That file is over 3 MB. Try a shorter clip.");
    try {
      await saveAlarmSound(file);
      setError(null);
      update({ alarmSound: "custom", customSoundName: file.name });
      preview("custom");
    } catch {
      setError("Couldn\u2019t save that file on this device.");
    }
  };
  const removeFile = async () => {
    setConfirmRemove(false);
    await deleteAlarmSound().catch(() => undefined);
    update({ customSoundName: null, alarmSound: settings.alarmSound === "custom" ? "bell" : settings.alarmSound });
  };

  return (
    <Card
      className="sl-settings-wide"
      title="Alarm and notifications"
      subtitle="Rings only when a break ends. Resume focus or Stop alarm turns it off."
      action={
        <Button variant="ghost" size="sm" onClick={togglePreview} aria-pressed={previewing}>
          {previewing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {previewing ? "Stop" : "Preview"}
        </Button>
      }
    >
      <div className="sl-setting-list">
        <SettingRow label="Sound" id="alarm-sound">
          <div className="sb-option-row">
            {SOUNDS.map((s) => (
              <Button
                key={s.id}
                variant="ghost"
                size="sm"
                selected={settings.alarmSound === s.id}
                onClick={() => {
                  update({ alarmSound: s.id });
                  preview(s.id);
                }}
              >
                {s.label}
              </Button>
            ))}
            {settings.customSoundName && (
              <Button
                variant="ghost"
                size="sm"
                selected={settings.alarmSound === "custom"}
                onClick={() => {
                  update({ alarmSound: "custom" });
                  preview("custom");
                }}
              >
                Your sound
              </Button>
            )}
          </div>
        </SettingRow>

        <SettingRow label="Your own sound" hint="An audio file up to 3 MB. It loops until the alarm stops." id="alarm-file">
          <input ref={fileRef} type="file" accept="audio/*" className="sr-only" tabIndex={-1} onChange={(e) => void onFile(e)} />
          {settings.customSoundName ? (
            <div className="sl-file">
              <span className="sl-file-name" title={settings.customSoundName}>
                {settings.customSoundName}
              </span>
              <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
                Replace
              </Button>
              <Button variant="ghost" size="sm" aria-label="Remove your sound" onClick={() => setConfirmRemove(true)}>
                <Trash2 size={16} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <Button variant="soft" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload size={16} aria-hidden="true" />
              Upload sound
            </Button>
          )}
          {error && (
            <p className="sb-hint sb-hint-error" role="alert">
              {error}
            </p>
          )}
        </SettingRow>

        <SettingRow label="Ring for" hint="Unless you answer it sooner." id="alarm-length">
          <div className="sb-option-row">
            {ALARM_LENGTHS.map((s) => (
              <Button key={s} variant="ghost" size="sm" selected={settings.alarmSeconds === s} onClick={() => update({ alarmSeconds: s })}>
                {lengthLabel(s)}
              </Button>
            ))}
          </div>
        </SettingRow>

        <SettingRow label="Volume" id="alarm-volume">
          <div className="sl-range">
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(settings.alarmVolume * 100)}
              aria-labelledby="alarm-volume"
              onChange={(e) => update({ alarmVolume: Number(e.target.value) / 100 })}
              onPointerUp={() => preview()}
              onKeyUp={() => preview()}
            />
            <span className="sl-range-value">{Math.round(settings.alarmVolume * 100)}%</span>
          </div>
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

        <SettingRow label="Notifications" hint="So you hear about it with StudyBuddy in another tab." id="alarm-notify">
          {permission === "granted" ? (
            <span className="sb-hint">On for this browser</span>
          ) : permission === "denied" ? (
            <span className="sb-hint">{"Blocked. Allow them in your browser\u2019s site settings."}</span>
          ) : permission === "unsupported" ? (
            <span className="sb-hint">Not available in this browser</span>
          ) : (
            <Button variant="soft" size="sm" onClick={askPermission}>
              Allow notifications
            </Button>
          )}
        </SettingRow>
      </div>
      <Dialog
        open={confirmRemove}
        title="Remove your alarm sound?"
        body={`${settings.customSoundName ?? "The file"} is deleted from this browser. You can upload it again.`}
        cancelLabel="Keep sound"
        confirmLabel="Remove sound"
        tone="danger"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void removeFile()}
      />
    </Card>
  );
}
