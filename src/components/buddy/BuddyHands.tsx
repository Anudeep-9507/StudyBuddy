import type { ReactNode } from "react";

/** What Buddy's hands are doing. They only exist while there is something to do. */
export type HandPose =
  | "wave"
  | "cheer"
  | "celebrate"
  | "cheeks"
  | "chin"
  | "clasp"
  | "fists"
  | "visor"
  | "page"
  | "reach"
  | "twirl"
  | "wings"
  | "jump"
  | "tap"
  | "sway"
  | "scratch"
  | "specs"
  | "stick"
  | "poke"
  | "copter"
  | "copterStick"
  | "point"
  | "five"
  | "deal";

/* The white mittens. Drawn around the palm: fingers up, thumb to the left. */
const OPEN = (
  <>
    <path
      className="bd-mitt"
      d="M-4.8 6.4 C-5.4 4.6 -6 3.2 -7 2.2 C-9.6 1.2 -13 -1.6 -12.6 -4.8 C-12.2 -7.4 -9 -7.8 -7.4 -5.6 C-6.8 -4.8 -6.4 -4.2 -6 -3.8 C-6.6 -9.6 -4 -13.4 .6 -13.4 C5.4 -13.4 8 -9.6 7.6 -4.4 C7.3 -.6 6.4 3.2 5 6.4 Z"
    />
    <path className="bd-mitt-shade" d="M4 -11.6 C6.4 -9.6 6.8 -6.6 6.5 -4 C6.2 -.8 5.4 2.6 4.2 5.4 L1.8 5.4 C4 1 5.2 -5.6 4 -11.6 Z" />
    <path className="bd-mitt-seam" d="M-6 -3.8 C-5.6 -2.2 -4.8 -1 -3.6 -.4" />
    <rect className="bd-mitt" x={-6.4} y={5} width={12.8} height={5.2} rx={2.6} />
  </>
);
/** Also holds the pencil on the welcome screens. */
export const FIST = (
  <>
    <path className="bd-mitt" d="M-5 6.4 C-7.4 4 -8.2 .6 -7.6 -2.6 C-6.9 -6.4 -3.8 -8 .2 -8 C4.6 -8 7.6 -6 7.9 -2 C8.1 1.2 7.2 4.4 5 6.4 Z" />
    <path className="bd-mitt-shade" d="M5 -6 C6.8 -4.8 7 -2.6 6.8 -.8 C6.6 1.8 5.8 4 4.4 5.4 L2.2 5.4 C5 2.4 6 -2 5 -6 Z" />
    <path className="bd-mitt" d="M-7.4 -1.4 C-7.6 -4 -4.8 -4.8 -2.8 -3.8 L2 -2 C4.2 -1 3.8 2 1.4 2 C-1.4 2.2 -5 2.4 -7 .8 Z" />
    <rect className="bd-mitt" x={-6.4} y={5} width={12.8} height={5.2} rx={2.6} />
  </>
);

/** A fist with one finger out. */
const POINT = (
  <>
    <path className="bd-mitt" d="M-4.6 -4 C-5 -10 -5 -20.5 -1 -20.5 C3 -20.5 3 -10 2.8 -4 Z" />
    {FIST}
  </>
);

interface HandProps {
  side: "l" | "r";
  x: number;
  y: number;
  turn?: number;
  /** Thumb on the other side. Defaults to thumbs pointing inwards. */
  mirror?: boolean;
  fist?: boolean;
}

function Hand({ side, x, y, turn = 0, mirror = side === "l", fist }: HandProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`bd-hand bd-hand-${side}`}>
        <g transform={`rotate(${turn}) scale(${mirror ? -1.12 : 1.12} 1.12)`}>{fist ? FIST : OPEN}</g>
      </g>
    </g>
  );
}

const POSES: Record<HandPose, ReactNode> = {
  point: (
    <>
      <Hand side="l" x={35} y={88} turn={14} />
      <g transform="translate(112 82)">
        <g className="bd-hand bd-hand-r">
          <g transform="rotate(86) scale(1.2)">{POINT}</g>
        </g>
      </g>
    </>
  ),
  /* A big open palm, close to you. */
  five: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <g transform="translate(116 46) scale(1.5)">
        <Hand side="r" x={0} y={0} turn={8} />
      </g>
    </>
  ),
  /* One hand held out to shake. */
  deal: (
    <g transform="translate(112 88) scale(1.35)">
      <Hand side="r" x={0} y={0} turn={64} />
    </g>
  ),
  wave: <Hand side="r" x={116} y={58} turn={12} />,
  cheer: (
    <>
      <Hand side="l" x={13} y={56} turn={-14} fist />
      <Hand side="r" x={117} y={54} turn={14} fist />
    </>
  ),
  celebrate: (
    <>
      <Hand side="l" x={11} y={46} turn={-18} />
      <Hand side="r" x={119} y={50} turn={18} />
    </>
  ),
  cheeks: (
    <>
      <Hand side="l" x={35} y={88} turn={14} />
      <Hand side="r" x={98} y={85} turn={-14} />
    </>
  ),
  chin: <Hand side="r" x={82} y={97} turn={-34} fist />,
  clasp: (
    <>
      <Hand side="l" x={58} y={99} turn={42} fist />
      <Hand side="r" x={75} y={99} turn={-42} fist />
    </>
  ),
  fists: (
    <>
      <Hand side="l" x={17} y={86} turn={24} fist />
      <Hand side="r" x={117} y={84} turn={-24} fist />
    </>
  ),
  visor: <Hand side="r" x={94} y={50} turn={-72} mirror />,
  page: <Hand side="r" x={101} y={34} turn={-24} />,
  reach: (
    <>
      <Hand side="l" x={17} y={42} turn={-10} />
      <Hand side="r" x={114} y={44} turn={10} />
    </>
  ),
  twirl: (
    <>
      <Hand side="l" x={13} y={72} turn={-68} />
      <Hand side="r" x={119} y={70} turn={68} />
    </>
  ),
  wings: (
    <>
      <Hand side="l" x={15} y={72} turn={-58} />
      <Hand side="r" x={118} y={70} turn={58} />
    </>
  ),
  jump: (
    <>
      <Hand side="l" x={14} y={62} turn={-22} />
      <Hand side="r" x={118} y={60} turn={22} />
    </>
  ),
  tap: <Hand side="r" x={92} y={92} turn={-24} />,
  sway: (
    <>
      <Hand side="l" x={16} y={68} turn={-16} fist />
      <Hand side="r" x={117} y={66} turn={16} fist />
    </>
  ),
  scratch: <Hand side="l" x={27} y={42} turn={30} />,
  specs: (
    <>
      <Hand side="l" x={40} y={73} turn={62} fist />
      <Hand side="r" x={94} y={69} turn={-62} fist />
    </>
  ),
  /* Inspecting: one fist on his hip, the other mitten reaching down to prod whatever he stands on. */
  poke: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <Hand side="r" x={106} y={100} turn={150} />
    </>
  ),
  /* Flying: both mittens up on top of his head, holding the copter on. */
  copter: (
    <>
      <Hand side="l" x={52} y={40} turn={28} />
      <Hand side="r" x={80} y={38} turn={-28} />
    </>
  ),
  /* Flying back to his post while strict: one mitten holds the copter on, the other keeps the stick. */
  copterStick: (
    <>
      <Hand side="l" x={52} y={40} turn={28} />
      <g className="bd-stick-fly">
        <path className="bd-stick-edge" d="M113 76 L134 36" />
        <path className="bd-stick-wood" d="M113 76 L134 36" />
        <path className="bd-stick-tip" d="M132.2 39.4 L134 36" />
      </g>
      <Hand side="r" x={112} y={78} turn={-28} fist />
    </>
  ),
  stick: (
    <>
      <Hand side="l" x={18} y={99} turn={-72} />
      <g className="bd-stick">
        <path className="bd-stick-edge" d="M116 98 L18 93" />
        <path className="bd-stick-wood" d="M116 98 L18 93" />
        <path className="bd-stick-tip" d="M22 93.2 L18 93" />
      </g>
      <Hand side="r" x={107} y={98} turn={-64} fist />
    </>
  ),
};

export function BuddyHands({ pose, leaving }: { pose: HandPose; leaving?: boolean }) {
  return (
    <g key={pose} className={`bd-hands bd-hands-${pose}${leaving ? " is-leaving" : ""}`}>
      {POSES[pose]}
    </g>
  );
}
