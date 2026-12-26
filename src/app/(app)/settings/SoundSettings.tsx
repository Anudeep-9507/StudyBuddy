"use client";

import { Pause, Play, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button, Card, Dialog, SettingRow } from "@/components/ui";
import { deleteAlarmSound, MAX_SOUND_BYTES, saveAlarmSound } from "@/lib/preferences/alarm-sound";
import { ALARM_LENGTHS, MAX_VOLUME, useSettings, type AlarmSound } from "@/lib/preferences/settings";
import { ringAlarm, stopAlarm } from "@/lib/study-loop/alarm";
import { playTimerSound } from "@/lib/study-loop/timer-sounds";

const SOUNDS: { id: Exclude<AlarmSound, "custom">; label: string }[] = [
  { id: "bell", label: "Bell" },
  { id: "digital", label: "Digital" },
  { id: "chime", label: "Soft chime" },
];
const PREVIEW_SECONDS = 4;
const lengthLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`);

/** What StudyBuddy plays: how loud, the timer's soft sounds, and the alarm that ends a break. Buddy's own switch is with him. */
export function SoundSettings() {
  const [settings, update] = useSettings();
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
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
    <>
      <Card title="Volume and timer">
        <div className="sl-setting-list">
          <SettingRow label="Volume" hint="For the alarm, timer sounds and Buddy. 100% is normal; above that, sounds are boosted." id="alarm-volume">
            <div className="sl-range">
              <input
                type="range"
                min={10}
                max={MAX_VOLUME * 100}
                step={5}
                value={Math.round(settings.alarmVolume * 100)}
                aria-labelledby="alarm-volume"
                aria-valuetext={`${Math.round(settings.alarmVolume * 100)}%`}
                list="alarm-volume-marks"
                onChange={(e) => update({ alarmVolume: Number(e.target.value) / 100 })}
                onPointerUp={() => preview()}
                onKeyUp={() => preview()}
              />
              <datalist id="alarm-volume-marks">
                <option value={100} />
              </datalist>
              <span className="sl-range-value">{Math.round(settings.alarmVolume * 100)}%</span>
            </div>
          </SettingRow>

          <SettingRow label="Timer sounds" hint="Soft sounds when a slot starts, pauses or is done. The break alarm rings either way." id="timer-sounds">
            <div className="sb-option-row">
              <Button
                variant="ghost"
                size="sm"
                selected={settings.timerSounds}
                onClick={() => {
                  update({ timerSounds: true });
                  playTimerSound("complete");
                }}
              >
                On
              </Button>
              <Button variant="ghost" size="sm" selected={!settings.timerSounds} onClick={() => update({ timerSounds: false })}>
                Off
              </Button>
            </div>
          </SettingRow>
        </div>
      </Card>
      <Card
        title="Break alarm"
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
    </>
  );
}
