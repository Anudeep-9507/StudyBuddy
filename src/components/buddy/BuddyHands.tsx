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
  | "deal"
  | "rub"
  | "tinker"
  | "screw"
  | "raise"
  | "flag"
  | "trophy"
  | "camera"
  | "notepad"
  | "sign"
  | "cover"
  | "barbell"
  | "juggle"
  | "jab"
  | "gift"
  | "torch"
  | "hips"
  | "staff"
  | "umbrella"
  | "overhead"
  | "crank";

/* The white mittens. Drawn around the palm: fingers up, thumb to the left. */
/** Also the hand that meets his in a high five (streak/CloserStage.tsx). */
export const OPEN = (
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
export const POINT = (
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
  /* Both fists up: holding the strings of a parachute, or pushing off the ground when he is upside down. */
  overhead: (
    <>
      <Hand side="l" x={22} y={50} turn={-12} fist />
      <Hand side="r" x={112} y={48} turn={12} fist />
    </>
  ),
  /* One fist on the copter's stem, the other batting its blades round. */
  crank: (
    <>
      <Hand side="l" x={54} y={38} turn={28} fist />
      <Hand side="r" x={88} y={22} turn={-20} />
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
  /* Crying: both fists rubbing his eyes. */
  rub: (
    <>
      <Hand side="l" x={47} y={80} turn={40} fist />
      <Hand side="r" x={87} y={77} turn={-40} fist />
    </>
  ),
  /* Mending the copter: it sits in his left fist, a little wrench in his right turns the hub. */
  tinker: (
    <>
      <g className="bd-mini-copter">
        <path className="bd-copter-stem" d="M44 104 V90" />
        <circle className="bd-copter-hub" cx={44} cy={89.5} r={3} />
        <g className="bd-mini-blades">
          <path className="bd-copter-blade" d="M44 88.5 C36 85.8 25 86 19 88 C25 90.4 36 90.6 44 88.5 Z" />
          <path className="bd-copter-blade" d="M44 88.5 C52 85.8 63 86 69 88 C63 90.4 52 90.6 44 88.5 Z" />
        </g>
      </g>
      <Hand side="l" x={44} y={107} turn={8} fist />
      <g className="bd-wrench">
        <path className="bd-wrench-body" d="M96 104 L54 96" />
        <path className="bd-wrench-jaw" d="M49.5 91.5 a5 5 0 1 0 1.2 9 l-.6 -3.6 -2.8 -2.2 z" />
      </g>
      <g className="bd-fix-sparks">
        <path className="bd-fix-spark" d="M40 84 L37 79" />
        <path className="bd-fix-spark" d="M49 83 L51.5 77.5" />
        <path className="bd-fix-spark" d="M34 90 L29 89" />
      </g>
      <Hand side="r" x={97} y={105} turn={-30} fist />
    </>
  ),
  /* Mending: the copter in his left fist, a screwdriver in his right, its tip on the screw in the hub. */
  screw: (
    <>
      <g className="bd-mini-copter">
        <path className="bd-copter-stem" d="M44 104 V90" />
        <circle className="bd-copter-hub" cx={44} cy={89.5} r={3} />
        <g className="bd-mini-blades">
          <path className="bd-copter-blade" d="M44 88.5 C36 85.8 25 86 19 88 C25 90.4 36 90.6 44 88.5 Z" />
          <path className="bd-copter-blade" d="M44 88.5 C52 85.8 63 86 69 88 C63 90.4 52 90.6 44 88.5 Z" />
        </g>
      </g>
      <Hand side="l" x={44} y={107} turn={8} fist />
      <g className="bd-screwdriver">
        <g className="bd-screwdriver-push">
          <path className="bd-driver-shaft" d="M47 90.5 L74 98" />
          <path className="bd-driver-tip" d="M46 90.2 L49.5 91.2" />
          <path className="bd-driver-handle-edge" d="M75 98.3 L89 102.2" />
          <path className="bd-driver-handle" d="M75 98.3 L89 102.2" />
          <path className="bd-driver-grip" d="M79 97.2 L78 101.6 M84 98.6 L83 103" />
        </g>
      </g>
      <g className="bd-fix-sparks is-screw">
        <path className="bd-fix-spark" d="M41 84 L39 79.5" />
        <path className="bd-fix-spark" d="M48 83.5 L50.5 79" />
      </g>
      <Hand side="r" x={83} y={101} turn={-62} fist />
    </>
  ),
  /* The test spin: copter held up high in one mitten, the other on his hip. */
  raise: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <g className="bd-raised-copter">
        <path className="bd-copter-stem" d="M106 46 V30" />
        <circle className="bd-copter-hub" cx={106} cy={29.5} r={3} />
        <g className="bd-raised-blades">
          <path className="bd-copter-blade" d="M106 28.5 C98 25.8 87 26 81 28 C87 30.4 98 30.6 106 28.5 Z" />
          <path className="bd-copter-blade" d="M106 28.5 C114 25.8 125 26 131 28 C125 30.4 114 30.6 106 28.5 Z" />
        </g>
      </g>
      <Hand side="r" x={106} y={50} turn={0} fist />
    </>
  ),
  /* A flagpole in his left fist, planted beside him, the other fist on his hip. The number is drawn by BuddyHands. */
  flag: (
    <>
      <Hand side="r" x={113} y={86} turn={-26} fist />
      <path className="bd-pole-edge" d="M10 113 V14" />
      <path className="bd-pole" d="M10 113 V14" />
      <circle className="bd-pole-top" cx={10} cy={12} r={4} />
    </>
  ),
  /* A gold cup held up over his head in both fists. */
  trophy: (
    <>
      <g className="bd-cup">
        <path className="bd-cup-ear" d="M54 -14 C42 -16 42 0 57 1 M80 -14 C92 -16 92 0 77 1" />
        <path className="bd-cup-gold" d="M52 -19 H82 C82 -3 77 5 70 6 V13 H77 V19 H57 V13 H64 V6 C57 5 52 -3 52 -19 Z" />
        <path className="bd-cup-shine" d="M57 -14 C57 -7 58 -3 61 0" />
        <path className="bd-cup-star" d="M69 -14 l1.8 3.9 4.2 .5 -3.1 2.9 .8 4.1 -3.7 -2 -3.7 2 .8 -4.1 -3.1 -2.9 4.2 -.5 z" />
      </g>
      <g className="bd-cup-glints">
        <path className="bd-fix-spark" d="M42 -22 L36 -28" />
        <path className="bd-fix-spark" d="M67 -27 V-35" />
        <path className="bd-fix-spark" d="M92 -22 L98 -28" />
      </g>
      <Hand side="l" x={51} y={21} turn={24} fist />
      <Hand side="r" x={83} y={20} turn={-24} fist />
    </>
  ),
  /* A camera held up to his right eye in both fists, the other eye shut. */
  camera: (
    <>
      <g className="bd-flash">
        <path className="bd-flash-ray" d="M63 34 L58 24 M72 31 V19 M81 34 L87 25" />
      </g>
      <path className="bd-camera-body" d="M62 50 H68 L71 43 H86 L89 50 H106 C109 50 111 52 111 55 V78 C111 81 109 83 106 83 H62 C59 83 57 81 57 78 V55 C57 52 59 50 62 50 Z" />
      <path className="bd-camera-band" d="M57 58 H111 V65 H57 Z" />
      <circle className="bd-camera-ring" cx={84} cy={67} r={12.5} />
      <circle className="bd-camera-lens" cx={84} cy={67} r={8} />
      <circle className="bd-camera-shine" cx={81} cy={64} r={2.4} />
      <rect className="bd-camera-bulb" x={62} y={43} width={9} height={7} rx={2} />
      <rect className="bd-camera-button" x={97} y={46.5} width={9} height={4} rx={1.6} />
      <Hand side="l" x={55} y={77} turn={26} fist />
      <Hand side="r" x={113} y={73} turn={-26} fist />
    </>
  ),
  /* A notepad propped in his left mitten, a pencil in his right ticking its lines. */
  notepad: (
    <>
      <g transform="rotate(-8 40 96)">
        <rect className="bd-pad" x={24} y={80} width={34} height={38} rx={3.5} />
        <path className="bd-pad-top" d="M24 87 V83.5 C24 81.5 25.5 80 27.5 80 H54.5 C56.5 80 58 81.5 58 83.5 V87 Z" />
        <path className="bd-pad-line" d="M37 94 H53 M37 102 H53 M37 110 H48" />
        <path className="bd-pad-tick" pathLength={1} d="M28.5 93.5 l2 2.2 l3.6 -4.2" />
        <path className="bd-pad-tick" pathLength={1} d="M28.5 101.5 l2 2.2 l3.6 -4.2" />
        <path className="bd-pad-tick" pathLength={1} d="M28.5 109.5 l2 2.2 l3.6 -4.2" />
      </g>
      <Hand side="l" x={21} y={104} turn={34} fist />
      <g className="bd-jotting">
        <path className="bd-pencil-edge" d="M61 97 L80 80" />
        <path className="bd-pencil" d="M61 97 L80 80" />
        <path className="bd-pencil-tip" d="M58 99.8 L61 97" />
        <Hand side="r" x={77} y={90} turn={-40} fist />
      </g>
    </>
  ),
  /* Peekaboo: both mittens over his eyes. */
  cover: (
    <>
      <Hand side="l" x={53} y={72} turn={14} />
      <Hand side="r" x={82} y={69} turn={-14} />
    </>
  ),
  /* Weightlifting: the bar in both fists. */
  barbell: (
    <g className="bd-barbell">
      <path className="bd-bar" d="M4 18 H128" />
      <rect className="bd-plate" x={-1} y={5} width={7} height={26} rx={3} />
      <rect className="bd-plate" x={8} y={0} width={8} height={36} rx={3} />
      <rect className="bd-plate" x={116} y={0} width={8} height={36} rx={3} />
      <rect className="bd-plate" x={126} y={5} width={7} height={26} rx={3} />
      <Hand side="l" x={36} y={19} fist />
      <Hand side="r" x={96} y={19} fist />
    </g>
  ),
  /* Three balls going from hand to hand over his head. Each group carries one across, the ball in it goes up and down. */
  juggle: (
    <>
      {[0, 1, 2].map((i) => (
        <g key={i} className={`bd-ball-across is-${i}`}>
          <circle className={`bd-ball bd-confetti-${i}`} cx={14} cy={76} r={7} />
        </g>
      ))}
      <Hand side="l" x={13} y={88} turn={-52} />
      <Hand side="r" x={117} y={86} turn={52} />
    </>
  ),
  /* Poking you back: a finger that comes at the screen. */
  jab: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <g transform="translate(104 88)">
        <g className="bd-hand bd-hand-r">
          <g transform="rotate(-12) scale(1.5)">{POINT}</g>
        </g>
      </g>
    </>
  ),
  /* A flower, held out. */
  gift: (
    <>
      <Hand side="l" x={35} y={92} turn={14} />
      <g className="bd-flower">
        <path className="bd-flower-stem" d="M108 84 C106 70 110 60 108 46" />
        <path className="bd-flower-leaf" d="M108 68 C114 60 121 60 124 63 C120 70 113 71 108 68 Z" />
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} className="bd-petal" cx={108} cy={31} rx={6} ry={7.5} transform={`rotate(${a} 108 40)`} />
        ))}
        <circle className="bd-flower-heart" cx={108} cy={40} r={5} />
        <Hand side="r" x={108} y={84} turn={-10} fist />
      </g>
    </>
  ),
  /* A burning torch in his right fist, the other fist on his hip. */
  torch: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <g className="bd-torch">
        <path className="bd-torch-edge" d="M113 88 L125 44" />
        <path className="bd-torch-wood" d="M113 88 L125 44" />
        <path className="bd-torch-wrap" d="M122.6 53 L125.4 42.6" />
        <g className="bd-torch-fire">
          <path className="bd-torch-outer" d="M127 14 C129 22 137 26 135.5 36 C134.5 43 130 46 125.5 45 C119 44 116.5 38 118.5 32 C120 27 125 24 127 14 Z" />
          <path className="bd-torch-inner" d="M127 28 C129 33 131.5 35 130.5 39 C129.7 42.5 127.5 43.5 125.5 43 C122.5 42 121.8 39 123 36 C124 33.5 126 32 127 28 Z" />
        </g>
        <Hand side="r" x={114} y={82} turn={14} fist />
      </g>
    </>
  ),
  /* An umbrella held out to his right, over whatever stands beside him; the other fist on his hip. */
  umbrella: (
    <>
      <Hand side="l" x={22} y={86} turn={26} fist />
      <g className="bd-umbrella">
        <path className="bd-umbrella-pole-edge" d="M112 94 L176 -20" />
        <path className="bd-umbrella-pole" d="M112 94 L176 -20" />
        <g className="bd-umbrella-top">
          <path className="bd-umbrella-cloth" d="M124 -12 C128 -48 158 -66 192 -58 C226 -50 246 -22 242 12 C234 2 222 0 212 5 C204 -8 190 -12 179 -6 C170 -18 156 -22 148 -14 C140 -20 131 -19 124 -12 Z" />
          <path className="bd-umbrella-rib" d="M148 -14 C154 -36 170 -52 192 -58 M179 -6 C178 -28 182 -46 192 -58 M212 5 C214 -22 206 -46 192 -58" />
          <circle className="bd-umbrella-tip" cx={193} cy={-61} r={4} />
        </g>
        <Hand side="r" x={114} y={84} turn={18} fist />
      </g>
    </>
  ),
  /* Fists on his hips, proud. */
  hips: (
    <>
      <Hand side="l" x={21} y={86} turn={34} fist />
      <Hand side="r" x={112} y={82} turn={-34} fist />
    </>
  ),
  /* Hiking: a stick with a little pennant in his right fist, the left one swinging. */
  staff: (
    <>
      <Hand side="l" x={16} y={72} turn={-20} fist />
      <g className="bd-staff">
        <path className="bd-pole-edge" d="M117 112 V30" />
        <path className="bd-pole" d="M117 112 V30" />
        <path className="bd-staff-flag" d="M117 32 L139 39 L117 47 Z" />
        <Hand side="r" x={117} y={72} turn={4} fist />
      </g>
    </>
  ),
  /* A cardboard sign held in both mittens, just under his face. The words are drawn by BuddyHands. */
  sign: null,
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

/** The cloth on the pole, with what the flag stands for, and the fist in front of the pole. */
function Flag({ label }: { label: string }) {
  return (
    <>
      <g className="bd-cloth">
        <path className="bd-cloth-edge" d="M10 18 C0 13 -12 24 -29 18 V45 C-12 51 0 40 10 45 Z" />
        <text className="bd-cloth-text" x={-9.5} y={37.5} textAnchor="middle" fontSize={label.length > 3 ? 12 : label.length > 2 ? 15 : 18}>
          {label}
        </text>
      </g>
      <Hand side="l" x={10} y={74} turn={4} fist />
    </>
  );
}

/** His sign: what he is asking, and the name of who he is asking when it fits. */
function Sign({ name }: { name: string }) {
  return (
    <>
      <g className="bd-sign">
        <rect className="bd-sign-board" x={18} y={92} width={92} height={name ? 31 : 23} rx={4} />
        <text className="bd-sign-text" x={64} y={name ? 104.5 : 107.5} textAnchor="middle" fontSize={11.5}>
          Please stay{name && ","}
        </text>
        {name && (
          <text className="bd-sign-text" x={64} y={117.5} textAnchor="middle" fontSize={name.length > 9 ? 10.5 : 13}>
            {name}
          </text>
        )}
      </g>
      <Hand side="l" x={18} y={106} turn={28} fist />
      <Hand side="r" x={110} y={106} turn={-28} fist />
    </>
  );
}

export function BuddyHands({ pose, leaving, flag }: { pose: HandPose; leaving?: boolean; flag?: string }) {
  return (
    <g key={pose} className={`bd-hands bd-hands-${pose}${leaving ? " is-leaving" : ""}`}>
      {POSES[pose]}
      {pose === "flag" && <Flag label={flag ?? ""} />}
      {pose === "sign" && <Sign name={flag ?? ""} />}
    </g>
  );
}
