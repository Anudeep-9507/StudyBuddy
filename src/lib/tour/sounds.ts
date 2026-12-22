"use client";

import { readSettings } from "@/lib/preferences/settings";

/**
 * The tour's sounds, made on the spot like the timer's chime. Each stop plays the next note of a rising scale and the
 * finish plays the whole tune. Softer than the alarm but on the same volume setting. Muting is remembered here.
 */
const KEY = "sb-tour-sound";
/** C major pentatonic from C5: any two notes sound good together. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export function tourMuted(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "off";
  } catch {
    return false;
  }
}
export function muteTour(off: boolean) {
  try {
    window.localStorage.setItem(KEY, off ? "off" : "on");
  } catch {
    // Private mode: not remembered.
  }
}

/** Runs `play` with the sound on. Audio can be missing, or blocked until the page has had a click. */
function sound(play: (ac: AudioContext, out: AudioNode, t: number) => void) {
  if (tourMuted()) return;
  try {
    if (!ctx || !master) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    if (ctx.state === "suspended" && !navigator.userActivation?.hasBeenActive) return;
    master.gain.value = 0.35 * readSettings().alarmVolume;
    play(ctx, master, ctx.currentTime + 0.02);
  } catch {
    // The tour works without it.
  }
}

function note(ac: AudioContext, out: AudioNode, hz: number, t: number, length: number, level: number, wave: OscillatorType = "sine", to?: number) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const pluck = (ac: AudioContext, out: AudioNode, hz: number, t: number, length = 0.5, level = 0.6) => {
  note(ac, out, hz, t, length, level);
  note(ac, out, hz * 2, t, length * 0.5, level * 0.25);
};

/** Buddy lands at a stop: a pop and the stop's own note. */
export const playStop = (step: number) =>
  sound((ac, out, t) => {
    note(ac, out, 320, t, 0.09, 0.4, "sine", 720);
    pluck(ac, out, SCALE[step % SCALE.length], t + 0.08);
  });
/** The copter takes him to the next one. */
export const playFly = () => sound((ac, out, t) => note(ac, out, 260, t, 0.32, 0.16, "triangle", 620));
/** He taps a tab in the menu. */
export const playTap = () => sound((ac, out, t) => note(ac, out, 900, t, 0.06, 0.35, "sine", 500));
/** Hello, with a wave. */
export const playHello = () => sound((ac, out, t) => [0, 2, 3].forEach((n, i) => pluck(ac, out, SCALE[n], t + i * 0.11)));
/** The finish: up the scale and a chord. */
export const playFinish = () =>
  sound((ac, out, t) => {
    [0, 1, 2, 3, 4, 5].forEach((n, i) => pluck(ac, out, SCALE[n], t + i * 0.08, 0.35, 0.45));
    [0, 2, 3, 5].forEach((n) => pluck(ac, out, SCALE[n], t + 0.56, 1.5, 0.35));
  });

/** Lets go of the speaker once the last note has faded. */
export function closeTourSound() {
  const old = ctx;
  ctx = master = null;
  if (old) window.setTimeout(() => void old.close(), 1800);
}
