"use client";

import { readSettings } from "@/lib/preferences/settings";
import { limiter } from "@/lib/soft-limit";

/**
 * The small sounds of focus mode, made on the spot like the alarm. They answer something that just happened: a slot
 * starts, a break begins, focus comes back, a slot is done. All in D major with the same soft mallet, so they belong
 * together, and well under the alarm, which only ever means "your break is over". Settings can turn them off.
 */
export type TimerSound = "start" | "break" | "resume" | "restart" | "adjust" | "stop" | "complete" | "added" | "tick";

interface Note {
  /** Seconds after the sound starts. */
  at: number;
  hz: number;
  /** Seconds until it has faded. */
  length: number;
  /** 0 to 1, before the volume setting. */
  level: number;
}

const D4 = 293.66;
const A4 = 440;
const D5 = 587.33;
const FS5 = 739.99;
const A5 = 880;
const D6 = 1174.66;
const FS6 = 1479.98;

/** What each one plays, and how much of the room it rings in (0 dry, 1 wet). */
export const TIMER_SOUNDS: Record<TimerSound, { room: number; notes: Note[] }> = {
  // Up a fifth: here we go.
  start: {
    room: 0.25,
    notes: [
      { at: 0, hz: D5, length: 0.45, level: 0.2 },
      { at: 0.12, hz: A5, length: 0.8, level: 0.2 },
    ],
  },
  // Three slow steps down, like breathing out.
  break: {
    room: 0.35,
    notes: [
      { at: 0, hz: A5, length: 0.6, level: 0.16 },
      { at: 0.18, hz: FS5, length: 0.6, level: 0.15 },
      { at: 0.36, hz: D5, length: 1, level: 0.15 },
    ],
  },
  // The start again, lower and quicker: picking up where it stopped.
  resume: {
    room: 0.2,
    notes: [
      { at: 0, hz: A4, length: 0.3, level: 0.2 },
      { at: 0.09, hz: D5, length: 0.6, level: 0.2 },
    ],
  },
  // Two short knocks on the same note: back to the top.
  restart: {
    room: 0.1,
    notes: [
      { at: 0, hz: D5, length: 0.16, level: 0.17 },
      { at: 0.13, hz: D5, length: 0.3, level: 0.17 },
    ],
  },
  // A longer break: one soft touch.
  adjust: { room: 0.1, notes: [{ at: 0, hz: FS5, length: 0.28, level: 0.14 }] },
  // Ended with the slot still open: settles down, no fanfare.
  stop: {
    room: 0.2,
    notes: [
      { at: 0, hz: D5, length: 0.35, level: 0.17 },
      { at: 0.14, hz: A4, length: 0.7, level: 0.17 },
    ],
  },
  // A slot is done: climbs the chord, then lets the whole of it ring out.
  complete: {
    room: 0.5,
    notes: [
      { at: 0, hz: D5, length: 0.6, level: 0.19 },
      { at: 0.11, hz: FS5, length: 0.6, level: 0.19 },
      { at: 0.22, hz: A5, length: 0.7, level: 0.19 },
      { at: 0.36, hz: D6, length: 1.9, level: 0.22 },
      { at: 0.37, hz: D4, length: 1.9, level: 0.16 },
      { at: 0.4, hz: A5, length: 1.7, level: 0.11 },
      { at: 0.43, hz: FS6, length: 1.6, level: 0.08 },
    ],
  },
  // A slot lands on the schedule.
  added: {
    room: 0.1,
    notes: [
      { at: 0, hz: A5, length: 0.14, level: 0.1 },
      { at: 0.06, hz: D6, length: 0.25, level: 0.09 },
    ],
  },
  // Something ticked off.
  tick: { room: 0.15, notes: [{ at: 0, hz: D6, length: 0.3, level: 0.13 }] },
};

/** The overtones of a soft wooden mallet: how high, how loud, and how much sooner each one fades. */
const PARTIALS: [ratio: number, level: number, fade: number][] = [
  [1, 1, 1],
  [2, 0.16, 0.6],
  [3.93, 0.1, 0.22],
];
const ROOM_SECONDS = 1.4;

function strike(ac: BaseAudioContext, out: AudioNode, note: Note, t: number) {
  for (const [ratio, level, fade] of PARTIALS) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const end = t + Math.max(0.05, note.length * fade);
    osc.frequency.value = note.hz * ratio;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(note.level * level, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(end + 0.02);
  }
}

/** The echo of a small room: noise that dies away. */
function roomEcho(ac: BaseAudioContext): AudioBuffer {
  const buffer = ac.createBuffer(2, Math.ceil(ac.sampleRate * ROOM_SECONDS), ac.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  }
  return buffer;
}

/** Plays `sound` into `ac` from `t` on. Apart from playTimerSound so it can be rendered without a speaker. */
export function renderTimerSound(ac: BaseAudioContext, sound: TimerSound, t: number, volume: number, echo: AudioBuffer = roomEcho(ac)) {
  const { room, notes } = TIMER_SOUNDS[sound];
  const out = limiter(ac);
  const dry = ac.createGain();
  dry.gain.value = volume;
  dry.connect(out);
  const wet = ac.createGain();
  wet.gain.value = room;
  const reverb = ac.createConvolver();
  reverb.buffer = echo;
  dry.connect(wet).connect(reverb).connect(out);
  for (const note of notes) strike(ac, dry, note, t + note.at);
}

let ctx: AudioContext | null = null;
let echo: AudioBuffer | null = null;
/** A sound the browser held back for longer than this has missed its moment. */
const LATE_MS = 400;

/**
 * Opens the speaker. Call it straight from a click when the sound comes only after a wait: some browsers allow audio
 * only from the click itself.
 */
export function wakeTimerSounds(): AudioContext | null {
  if (!readSettings().timerSounds) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== "running") ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/** Plays one of the timer's sounds, unless they are off or the browser blocks audio (until the page has had a click). */
export function playTimerSound(sound: TimerSound): void {
  const ac = wakeTimerSounds();
  if (!ac) return;
  const play = () => {
    echo ??= roomEcho(ac);
    renderTimerSound(ac, sound, ac.currentTime + 0.02, readSettings().alarmVolume, echo);
  };
  if (ac.state === "running") return play();
  const asked = performance.now();
  ac.resume().then(
    () => performance.now() - asked < LATE_MS && play(),
    () => undefined,
  );
}
