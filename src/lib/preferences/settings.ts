"use client";

import { useSyncExternalStore } from "react";

/**
 * Device-level settings for the timer alarm and Buddy, kept in localStorage next to the theme. A custom alarm
 * sound is a file, too big for localStorage, so it lives in IndexedDB (see alarm-sound.ts); only its name is here.
 */
export type AlarmSound = "bell" | "digital" | "chime" | "custom";
export type BuddySize = "small" | "medium" | "large";
export type BuddyChat = "quiet" | "normal" | "chatty";

export interface Settings {
  alarmSound: AlarmSound;
  /** How long the alarm rings, in seconds, unless answered first. */
  alarmSeconds: number;
  /** 0.1 to MAX_VOLUME. 1 is the normal level; above it, sounds are boosted. */
  alarmVolume: number;
  /** The small sounds when a slot starts, pauses or is done. The break alarm rings either way. */
  timerSounds: boolean;
  /** The uploaded file's name, when alarmSound is "custom". */
  customSoundName: string | null;
  /** Minutes before a slot starts that its reminder comes; null for none. */
  slotReminder: number | null;
  /** Puts the timer in a small window over other sites when a slot starts (study-loop/floating-window.ts). */
  floatingTimer: boolean;
  /** How strongly it shows while the student isn't pointing at it: MIN_FLOATING_OPACITY to 1. Its window stays solid either way. */
  floatingOpacity: number;
  buddySize: BuddySize;
  /** Walks and flies around the page; off keeps him on his spot. */
  buddyRoam: boolean;
  buddyChat: BuddyChat;
  /** Hops over and reacts to ticks, saves, errors and the like. */
  buddyReact: boolean;
  /** Buddy's now and then reminders to share, invite and bookmark (lib/share/reminders.ts). */
  shareReminders: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  alarmSound: "bell",
  alarmSeconds: 30,
  alarmVolume: 1,
  timerSounds: true,
  customSoundName: null,
  slotReminder: 5,
  floatingTimer: true,
  floatingOpacity: 1,
  buddySize: "medium",
  buddyRoam: true,
  buddyChat: "normal",
  buddyReact: true,
  shareReminders: true,
};

/** 200%: twice the normal level. */
export const MAX_VOLUME = 2;
/** Fainter than this, the time can't be read. */
export const MIN_FLOATING_OPACITY = 0.3;
export const ALARM_LENGTHS = [15, 30, 60, 120] as const;
export const SLOT_REMINDERS = [null, 0, 5, 10] as const;
/** Roaming size multiplier for each choice. */
export const BUDDY_SCALE: Record<BuddySize, number> = { small: 0.85, medium: 1, large: 1.2 };
/** Minimum ms between his unprompted lines. */
export const CHAT_GAP: Record<BuddyChat, number> = { quiet: 120000, normal: 40000, chatty: 18000 };

const KEY = "sb-settings";
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: Settings } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The current settings, outside React too (the alarm reads them when it rings). Stable between changes. */
export function readSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  const raw = readRaw();
  if (cached && cached.raw === raw) return cached.value;
  let value = DEFAULT_SETTINGS;
  try {
    if (raw) value = { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* A damaged entry falls back to the defaults. */
  }
  cached = { raw, value };
  return value;
}

export function updateSettings(patch: Partial<Settings>) {
  const next = { ...readSettings(), ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Private mode or storage full: keep it for this page at least. */
    cached = { raw: JSON.stringify(next), value: next };
  }
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const value = useSyncExternalStore(subscribe, readSettings, () => DEFAULT_SETTINGS);
  return [value, updateSettings];
}
