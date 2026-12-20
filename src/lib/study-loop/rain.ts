"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Soft rain for focus blocks, made in the browser (filtered brown noise with a slow swell), so there is no
 * audio file to load. Starts only from a tap, as browsers require.
 */
export function useRain(): [on: boolean, toggle: () => void] {
  const [on, setOn] = useState(false);
  const audio = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);

  const stop = useCallback(() => {
    const a = audio.current;
    audio.current = null;
    if (!a) return;
    a.gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.15);
    window.setTimeout(() => void a.ctx.close(), 600);
  }, []);

  const start = useCallback(() => {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    const seconds = 4;
    const buffer = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        // Brown noise for the body of the rain, a little white noise on top for the patter.
        data[i] = last * 3.5 + white * 0.04;
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 2400;
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 180;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // A slow swell so it doesn't sound like a loop.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.05;
    lfo.connect(lfoDepth).connect(gain.gain);
    source.connect(highpass).connect(lowpass).connect(gain).connect(ctx.destination);
    source.start();
    lfo.start();
    gain.gain.setTargetAtTime(0.32, ctx.currentTime, 0.4);
    audio.current = { ctx, gain };
    return true;
  }, []);

  const toggle = useCallback(() => {
    if (audio.current) {
      stop();
      setOn(false);
    } else if (start()) {
      setOn(true);
    }
  }, [start, stop]);

  useEffect(() => stop, [stop]);
  return [on, toggle];
}
