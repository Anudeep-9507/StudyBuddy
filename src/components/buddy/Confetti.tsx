import type { CSSProperties } from "react";

/* Where each piece starts and how it falls. Fixed, so server and browser agree. */
const PIECES = Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 83) % 700,
  turn: ((i * 71) % 360) + 180,
  drift: ((i * 29) % 80) - 40,
}));

/** One fall of confetti over the nearest positioned parent. Decoration only; hidden under reduced motion. */
export function Confetti() {
  return (
    <div className="bd-confetti" aria-hidden="true">
      {PIECES.map((c, i) => (
        <i key={i} style={{ left: `${c.left}%`, animationDelay: `${c.delay}ms`, "--turn": `${c.turn}deg`, "--drift": `${c.drift}px` } as CSSProperties} />
      ))}
    </div>
  );
}
