"use client";

import { useSyncExternalStore } from "react";
import { readSettings } from "@/lib/preferences/settings";

/**
 * Buddy's sounds for meeting him, the welcome questions and the tour, all made on the spot like the timer's chime.
 * Quiet, short, and on the alarm's volume setting. One mute for all of them, remembered on this device.
 */
const KEY = "sb-tour-sound";
/** Well under the alarm: these play while someone reads. */
const LEVEL = 0.35;
/** C major pentatonic from C5: any two notes sound good together, so steps can climb it. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

/* ---------- On and off ---------- */

const listeners = new Set<() => void>();
/** Used when storage is closed to us (private mode). */
let mutedHere = false;

export function isBuddyMuted(): boolean {
  try {
    return (window.localStorage.getItem(KEY) ?? (mutedHere ? "off" : "on")) === "off";
  } catch {
    return mutedHere;
  }
}
export function muteBuddy(off: boolean) {
  mutedHere = off;
  try {
    window.localStorage.setItem(KEY, off ? "off" : "on");
  } catch {
    // Not remembered, still obeyed.
  }
  if (off) hush();
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useBuddyMuted(): boolean {
  return useSyncExternalStore(subscribe, isBuddyMuted, () => false);
}

/* ---------- The instrument ---------- */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let hiss: AudioBuffer | null = null;
/** What he is saying now, so a new line cuts the old one short. */
let voice: GainNode | null = null;

/** Runs `play` unless muted. Audio can be missing, or blocked until the page has had a click. */
function sound(play: (ac: AudioContext, out: AudioNode, t: number) => void) {
  if (isBuddyMuted()) return;
  try {
    if (!ctx || !master) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      if (!navigator.userActivation?.hasBeenActive) return;
      void ctx.resume();
    }
    master.gain.value = LEVEL * readSettings().alarmVolume;
    play(ctx, master, ctx.currentTime + 0.02);
  } catch {
    // Everything works without sound.
  }
}

function hush() {
  if (ctx && voice) voice.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
  voice = null;
}

/** Lets go of the speaker once the last note has faded. */
export function closeBuddySounds() {
  const old = ctx;
  ctx = master = hiss = voice = null;
  if (old) window.setTimeout(() => void old.close(), 1800);
}

/** One note that swells in and fades, sliding to `to` when given. */
function note(ac: AudioContext, out: AudioNode, hz: number, t: number, length: number, level: number, wave: OscillatorType = "sine", to?: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.012, length / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const pluck = (ac: AudioContext, out: AudioNode, hz: number, t: number, length = 0.5, level = 0.6) => {
  note(ac, out, hz, t, length, level);
  note(ac, out, hz * 2, t, length * 0.5, level * 0.25);
};

/** A breath of noise around one pitch: paper, a clap, air. `swell` is how long it takes to arrive. */
function rustle(ac: AudioContext, out: AudioNode, hz: number, t: number, length: number, level: number, { q = 1, swell = 0.005, to }: { q?: number; swell?: number; to?: number } = {}) {
  if (!hiss) {
    hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = q;
  band.frequency.setValueAtTime(hz, t);
  if (to) band.frequency.exponentialRampToValueAtTime(to, t + length);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + swell);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(band).connect(gain).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + length + 0.02);
}

/* ---------- Buddy ---------- */

export type VoiceMood = "idle" | "happy" | "cheer" | "celebrate" | "focused" | "curious" | "sad" | "angry" | "sleepy" | "love";

/** Pitch, seconds per syllable, and which way a line ends. */
const VOICES: Record<VoiceMood, { hz: number; pace: number; end: number; wave?: OscillatorType }> = {
  idle: { hz: 440, pace: 0.085, end: 1 },
  happy: { hz: 494, pace: 0.08, end: 1.12 },
  cheer: { hz: 554, pace: 0.072, end: 1.26 },
  celebrate: { hz: 587, pace: 0.07, end: 1.34 },
  love: { hz: 523, pace: 0.095, end: 1.12 },
  curious: { hz: 466, pace: 0.09, end: 1.4 },
  focused: { hz: 370, pace: 0.09, end: 0.94 },
  sad: { hz: 349, pace: 0.13, end: 0.75 },
  angry: { hz: 262, pace: 0.075, end: 0.84, wave: "sawtooth" },
  sleepy: { hz: 247, pace: 0.17, end: 0.8 },
};
/** Steps he wanders between, in semitones. */
const STEPS = [0, 2, 4, 0, -3, 5, 2];

/** How a line sounds in his own babble: one short blip per syllable or so, the same every time for the same words. */
export function babble(text: string, mood: VoiceMood = "idle"): { hz: number; at: number; length: number }[] {
  const v = VOICES[mood];
  const letters = text.replace(/[^a-z]/gi, "");
  const count = Math.min(9, Math.max(2, Math.round(letters.length / 4)));
  return Array.from({ length: count }, (_, i) => {
    const code = letters.charCodeAt(Math.floor((i * letters.length) / count)) || 0;
    const last = i === count - 1;
    const ending = text.trim().endsWith("?") ? Math.max(v.end, 1.3) : v.end;
    return { hz: last ? v.hz * ending : v.hz * 2 ** (STEPS[code % STEPS.length] / 12), at: i * v.pace, length: last ? v.pace * 1.5 : v.pace * 0.85 };
  });
}

/** Says a line out loud, in babble. A little after whatever sound the click made. */
export const playVoice = (text: string, mood: VoiceMood = "idle", wait = 0.16) =>
  sound((ac, out, t) => {
    hush();
    const mouth = ac.createGain();
    mouth.connect(out);
    voice = mouth;
    const { wave = "triangle" } = VOICES[mood];
    for (const b of babble(text, mood)) note(ac, mouth, b.hz, t + wait + b.at, b.length, wave === "sawtooth" ? 0.13 : 0.3, wave, b.hz * 1.08);
  });

/** Asleep: breath in, breath out with a whistle. */
export const playSnore = () =>
  sound((ac, out, t) => {
    rustle(ac, out, 380, t, 0.9, 0.8, { q: 2, swell: 0.6, to: 620 });
    note(ac, out, 700, t + 1.1, 0.8, 0.13, "sine", 420);
  });
export const playMumble = () => playVoice("mm five more", "sleepy", 0.05);
/** Awake with a jolt: a gasp, and his pages flutter. */
export const playGasp = () =>
  sound((ac, out, t) => {
    note(ac, out, 330, t, 0.22, 0.35, "triangle", 990);
    [0, 1, 2, 3].forEach((i) => rustle(ac, out, 2400, t + 0.12 + i * 0.06, 0.05, 0.25));
    [2, 3, 5].forEach((n, i) => pluck(ac, out, SCALE[n], t + 0.34 + i * 0.09, 0.6, 0.4));
  });
export const playGiggle = () =>
  sound((ac, out, t) => {
    hush();
    [0, 1, 2, 3, 4].forEach((i) => note(ac, out, 660 + (i % 2) * 130 - i * 16, t + i * 0.085, 0.07, 0.28, "triangle", 860 + (i % 2) * 130));
  });
/** Two palms meeting, and a sparkle. */
export const playClap = () =>
  sound((ac, out, t) => {
    rustle(ac, out, 1500, t, 0.11, 1, { q: 0.8 });
    note(ac, out, 210, t, 0.09, 0.4, "sine", 120);
    [3, 5, 7].forEach((n, i) => pluck(ac, out, SCALE[n], t + 0.09 + i * 0.06, 0.4, 0.3));
  });
export const playBuzz = () => sound((ac, out, t) => [0, 0.26].forEach((d) => [150, 158].forEach((hz) => note(ac, out, hz, t + d, 0.2, 0.14, "square"))));
/** A page being folded, or turned. */
export const playPaper = () =>
  sound((ac, out, t) => {
    rustle(ac, out, 1800, t, 0.16, 0.35, { swell: 0.06, to: 3600 });
    rustle(ac, out, 3000, t + 0.13, 0.09, 0.2);
  });
export const playSip = () => sound((ac, out, t) => [392, 523.25].forEach((hz, i) => note(ac, out, hz, t + i * 0.13, 0.35, 0.3)));

/* ---------- Things people do ---------- */

/** A choice was made. */
export const playPop = () => sound((ac, out, t) => note(ac, out, 340, t, 0.08, 0.35, "sine", 760));
export const playTap = () => sound((ac, out, t) => note(ac, out, 900, t, 0.06, 0.3, "sine", 500));
/** Almost: two soft notes down. Never a buzzer. */
export const playOops = () => sound((ac, out, t) => [392, 329.63].forEach((hz, i) => note(ac, out, hz, t + i * 0.12, 0.18, 0.3)));
/** His pencil, one stroke. Called while he writes, so very quiet. */
export const playPencil = () => sound((ac, out, t) => rustle(ac, out, 3200 + Math.random() * 1200, t, 0.05, 0.09, { q: 1.5, swell: 0.015 }));
/** A second goes by. */
export const playTick = () => sound((ac, out, t) => note(ac, out, 1250, t, 0.035, 0.2));
/** The hold is filling: call it with how far along it is, 0 to 1. */
export const playRise = (k: number) => sound((ac, out, t) => note(ac, out, 330 * 2 ** k, t, 0.12, 0.2, "triangle"));

/** A step forward: the next note up the scale. */
export const playStep = (step: number) => sound((ac, out, t) => pluck(ac, out, SCALE[step % SCALE.length], t, 0.45, 0.45));
/** Buddy lands at a stop of the tour: a pop and the stop's own note. */
export const playStop = (step: number) =>
  sound((ac, out, t) => {
    note(ac, out, 320, t, 0.09, 0.4, "sine", 720);
    pluck(ac, out, SCALE[step % SCALE.length], t + 0.08);
  });
/** The copter takes him to the next one. */
export const playFly = () =>
  sound((ac, out, t) => {
    hush();
    note(ac, out, 260, t, 0.32, 0.16, "triangle", 620);
    rustle(ac, out, 500, t, 0.5, 0.12, { swell: 0.2, to: 1100 });
  });
/** Up and away with him: rotor blades beating while the pitch climbs and comes down again. */
export const playCopter = (seconds = 0.95) =>
  sound((ac, out, t) => {
    hush();
    const beats = Math.round(seconds * 18);
    for (let i = 0; i < beats; i++) rustle(ac, out, 520 + 300 * Math.sin((i / beats) * Math.PI), t + i / 18, 0.05, 0.3, { swell: 0.02 });
    note(ac, out, 294, t, seconds / 2, 0.12, "triangle", 587);
    note(ac, out, 587, t + seconds / 2, seconds / 2, 0.12, "triangle", 392);
  });
/** Hello, with a wave. */
export const playHello = () => sound((ac, out, t) => [0, 2, 3].forEach((n, i) => pluck(ac, out, SCALE[n], t + i * 0.11)));
/** A finish: up the scale and a chord. */
export const playFinish = () =>
  sound((ac, out, t) => {
    [0, 1, 2, 3, 4, 5].forEach((n, i) => pluck(ac, out, SCALE[n], t + i * 0.08, 0.35, 0.32));
    [0, 2, 3, 5].forEach((n) => pluck(ac, out, SCALE[n], t + 0.56, 1.5, 0.19));
  });
