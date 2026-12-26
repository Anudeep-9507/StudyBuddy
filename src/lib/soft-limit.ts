/** Up to here a sound passes untouched; above it, peaks are rounded off instead of cut, which would crackle. */
const KNEE = 0.7;
/** The loudest it can take in, as a multiple of what the speaker can play. */
const HEADROOM = 4;

/** What comes out for a peak of `v`: never over 1. */
export function softLimit(v: number): number {
  const size = Math.abs(v);
  return size <= KNEE ? v : Math.sign(v) * (KNEE + (1 - KNEE) * Math.tanh((size - KNEE) / (1 - KNEE)));
}

/** The last stop before the speaker for the small sounds, so that several notes at 200% volume don't distort. */
export function limiter(ac: BaseAudioContext): AudioNode {
  const into = ac.createGain();
  into.gain.value = 1 / HEADROOM;
  const shape = ac.createWaveShaper();
  shape.curve = Float32Array.from({ length: 2049 }, (_, i) => softLimit((i / 1024 - 1) * HEADROOM));
  into.connect(shape).connect(ac.destination);
  return into;
}
