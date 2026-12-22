import { loadAlarmSound } from "@/lib/preferences/alarm-sound";
import { readSettings, type AlarmSound } from "@/lib/preferences/settings";

/**
 * The timer's alarm. It rings for the length set in Settings (30 s by default) or until the student answers it,
 * in the sound they picked: a bell, a digital beeper, a soft chime or their own uploaded file. A system
 * notification goes with it when allowed and the tab is in the background. Browser-only; every call is a no-op
 * where the API is missing.
 */
let ringing: { stop: () => void; done: number } | null = null;

/** Stops a ring that is still going, for when the student has already answered it. */
export function stopAlarm(): void {
  if (!ringing) return;
  window.clearTimeout(ringing.done);
  ringing.stop();
  ringing = null;
}

interface Strike {
  at: number;
  hz: number;
  length: number;
  partials: [ratio: number, gain: number, wave: OscillatorType][];
}
/** One period of each built-in sound: its strikes and how long before it repeats. */
const PATTERNS: Record<Exclude<AlarmSound, "custom">, { period: number; strikes: Strike[] }> = {
  // Four bell strikes, ding-dong, a fourth apart: bright and clear without the shriek of a beeper.
  bell: {
    period: 1.3,
    strikes: [0, 1, 2, 3].map((k) => ({
      at: k * 0.15,
      hz: 1046.5 * (k % 2 ? 4 / 3 : 1),
      length: 0.3,
      partials: [
        [1, 0.9, "triangle"],
        [2, 0.35, "sine"],
        [3, 0.18, "sine"],
      ],
    })),
  },
  // The classic alarm clock: four quick beeps, then a gap.
  digital: {
    period: 1.1,
    strikes: [0, 1, 2, 3].map((k) => ({ at: k * 0.13, hz: 1975.5, length: 0.08, partials: [[1, 0.5, "square"]] })),
  },
  // A gentler rising chime, C E G, for quiet rooms.
  chime: {
    period: 2,
    strikes: [1046.5, 1318.5, 1568].map((hz, k) => ({
      at: k * 0.22,
      hz,
      length: 0.9,
      partials: [
        [1, 0.8, "sine"],
        [2, 0.2, "sine"],
      ],
    })),
  },
};

/**
 * As loud as the speaker allows: the sound is pushed into a soft limiter, so it gets dense instead of clipping.
 * `push` is how hard; the chime and the student's own file get less, to keep their character.
 */
function loud(ctx: BaseAudioContext, volume: number, push: number): AudioNode {
  const drive = ctx.createGain();
  drive.gain.value = push / 4;
  const limit = ctx.createWaveShaper();
  limit.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 4));
  limit.oversample = "2x";
  const master = ctx.createGain();
  master.gain.value = Math.min(1, Math.max(0.05, volume)) * 0.98;
  drive.connect(limit).connect(master).connect(ctx.destination);
  return drive;
}

/** One note of a sound, starting at `t`. */
function strike(ctx: BaseAudioContext, out: AudioNode, st: Strike, t: number) {
  for (const [ratio, level, wave] of st.partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = st.hz * ratio;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    // Held before it fades, which the ear hears as louder.
    gain.gain.setValueAtTime(level, t + st.length * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + st.length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + st.length + 0.02);
  }
}

function synth(sound: Exclude<AlarmSound, "custom">, seconds: number, volume: number): (() => void) | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const out = loud(ctx, volume, sound === "chime" ? 2 : 4);
  const { period, strikes } = PATTERNS[sound];
  for (let n = 0; n * period < seconds; n++) {
    for (const st of strikes) strike(ctx, out, st, ctx.currentTime + 0.05 + n * period + st.at);
  }
  return () => void ctx.close();
}

/** A slot is done: two rising notes, like a phone's notification. Short, and nothing like the alarm. */
const DONE: Strike[] = [783.99, 1174.66].map((hz, k) => ({
  at: k * 0.14,
  hz,
  length: k ? 0.7 : 0.25,
  partials: [
    [1, 0.8, "sine"],
    [2, 0.25, "sine"],
  ],
}));

/** Plays the completion sound once, at the volume chosen for the alarm. */
export function chimeDone(): void {
  try {
    const ctx = new AudioContext();
    const out = loud(ctx, readSettings().alarmVolume, 2);
    for (const st of DONE) strike(ctx, out, st, ctx.currentTime + 0.05 + st.at);
    window.setTimeout(() => void ctx.close(), 1500);
  } catch {
    // Audio can be blocked until the page has had a click; the Toast still shows.
  }
}

/** Plays the uploaded file on a loop. Null when there is none, so the bell rings instead. */
async function playFile(volume: number): Promise<(() => void) | null> {
  const blob = await loadAlarmSound();
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.loop = true;
  const ctx = new AudioContext();
  ctx.createMediaElementSource(audio).connect(loud(ctx, volume, 2));
  await audio.play();
  return () => {
    audio.pause();
    void ctx.close();
    URL.revokeObjectURL(url);
  };
}

/**
 * Rings for `seconds` (default: the length chosen in Settings, 30 s unless changed), in the chosen sound.
 * `sound` and `volume` override the settings, for the preview in Settings.
 */
export function ringAlarm(opts: { seconds?: number; sound?: AlarmSound; volume?: number } = {}): void {
  if (typeof window === "undefined") return;
  const settings = readSettings();
  const seconds = opts.seconds ?? settings.alarmSeconds;
  const sound = opts.sound ?? settings.alarmSound;
  const volume = opts.volume ?? settings.alarmVolume;
  stopAlarm();
  const token = { stop: () => {}, done: 0 };
  ringing = token;
  token.done = window.setTimeout(stopAlarm, seconds * 1000 + 300);
  const start = (stop: (() => void) | null) => {
    // Answered (or replaced) while the file was loading: don't start late.
    if (ringing !== token) return stop?.();
    token.stop = stop ?? (() => {});
  };
  try {
    if (sound === "custom") {
      playFile(volume)
        .then((stop) => start(stop ?? synth("bell", seconds, volume)))
        // Blocked or unreadable file: fall back to the bell.
        .catch(() => start(synth("bell", seconds, volume)));
    } else {
      start(synth(sound, seconds, volume));
    }
  } catch {
    // Audio can be blocked until the page has had a click; the Toast still shows.
  }
}

/**
 * Calls `fn` every second, also while the tab is in the background, where browsers slow page timers down to once a
 * minute and an alarm would ring late. Returns a function that stops it.
 */
export function everySecond(fn: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = fn;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = window.setInterval(fn, 1000);
    return () => window.clearInterval(id);
  }
}

/**
 * Sends a browser notification, when allowed. By default only while the tab is in the background; `always` is for
 * news the open page doesn't show by itself. A new one replaces an earlier one with the same `tag`.
 */
export function notify(title: string, body?: string, { tag = "studybuddy-timer", always = false }: { tag?: string; always?: boolean } = {}): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted" || (!always && document.visibilityState === "visible")) return;
  try {
    new Notification(title, { body, icon: "/brand/studybuddy-icon.png", tag });
  } catch {
    // Some browsers only allow notifications from a service worker.
  }
}

/** Asks once, from a click (Start focus), so the browser shows its prompt in context. */
export function askForNotifications(): void {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "default") void Notification.requestPermission();
}
