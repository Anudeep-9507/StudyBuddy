import { DEMO_PREFIX } from "./demo-id";
import { sinceRead } from "./lively";
import type { SeatChoice } from "./seats";
import type { Cheer, RoomEvent, RoomFace, RoomListing, RoomMember, StudyRoom } from "./types";

/**
 * Simulated people for The Common Room, for product videos (Anudeep, 27 Dec 2026). While an admin has them on, everyone
 * sees them, each with a blue dot at their name (components/rooms/DemoDot).
 * They exist only in the browser: nothing here is saved or sent. The numbers on Rooms and Today include them (Anudeep),
 * which the note says; everything the database counts doesn't.
 *
 * Everything follows from the clock, so every student and every screen sees the same: who is here today, what each of
 * them does right now, and what they said to each other in the last hour.
 */
export const DEMO_PEOPLE = { min: 16, max: 22 } as const;
/** Of the most there can be. */
const INDIAN = 13;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Someone sits down for this long, then starts over with a new sitting. Everyone at another time. */
const SITTING = 4 * HOUR;
/** One of them cheers another about this often. */
const CHEER_EVERY = 6 * SECOND;
/** Their day is the one in India, so it is the same day for everyone. */
const INDIA = 5.5 * HOUR;

/** At least twice as long as a day needs, so nobody from yesterday is back today. */
const INDIAN_NAMES = [
  "Aarav", "Diya", "Kabir", "Ananya", "Rohan", "Ishita", "Vihaan", "Meera", "Arjun", "Sneha", "Aditya", "Kavya", "Nikhil", "Pooja", "Siddharth",
  "Tanvi", "Karthik", "Riya", "Manish", "Shreya", "Harsh", "Nandini", "Varun", "Aisha", "Pranav", "Lakshmi", "Yash", "Divya", "Imran", "Simran",
  "Gaurav", "Keerthi", "Rahul", "Zoya", "Abhinav", "Mitali", "Sanjana", "Dev", "Anjali", "Farhan", "Swathi",
];
const WESTERN_NAMES = [
  "Emma", "Liam", "Sofia", "Noah", "Chloe", "Ethan", "Grace", "Lucas", "Hannah", "Oliver", "Mia", "Jack", "Clara", "Daniel", "Zoe", "Ben", "Isabella", "Leo", "Amelia", "Ryan", "Lucy", "Nathan", "Elena",
];

type Task = readonly [subject: string, ...notes: string[]];
/** What someone studies all day, so a tile doesn't jump from law to organic chemistry. */
const FIELDS: readonly (readonly Task[])[] = [
  [
    ["Physics", "Rotational motion problems", "Electrostatics, past papers", "Ray optics numericals"],
    ["Chemistry", "Organic reactions, second round", "Periodic trends", "Equilibrium numericals"],
    ["Maths", "Definite integrals", "Probability, 30 questions", "Vectors and 3D"],
  ],
  [
    ["Biology", "Human physiology notes", "Genetics, NCERT again", "Plant kingdom flashcards"],
    ["Chemistry", "Chemical bonding", "Biomolecules", "Mock test mistakes"],
    ["Physics", "Current electricity", "Laws of motion questions"],
  ],
  [
    ["Polity", "Fundamental rights", "Parliament, chapter 22"],
    ["History", "Modern India timeline", "Freedom struggle notes"],
    ["Economy", "Budget and fiscal policy", "Answer writing practice"],
    ["Current affairs", "This week's notes"],
  ],
  [
    ["Data structures", "Graphs: BFS and DFS", "Dynamic programming", "Trees, 5 problems"],
    ["Operating systems", "Deadlocks and scheduling", "Paging and memory"],
    ["Databases", "Normal forms", "SQL joins practice"],
  ],
  [
    ["Accounting", "Cash flow statements", "Consolidation, one more try"],
    ["Economics", "Elasticity problem set", "Macro, IS-LM"],
    ["Business law", "Contract act cases"],
  ],
  [
    ["Quant", "Time, speed and distance", "Number systems, timed set"],
    ["Reasoning", "Seating arrangements", "Syllogisms"],
    ["English", "Reading comprehension, 4 passages", "Vocabulary list 12"],
  ],
  [
    ["Statistics", "Hypothesis testing", "Regression homework"],
    ["Psychology", "Memory and learning, ch. 6", "Essay outline"],
    ["Thesis", "Rewriting chapter 2", "Literature review", "Fixing citations"],
  ],
  [
    ["Anatomy", "Upper limb", "Cranial nerves again"],
    ["Pharmacology", "Autonomic drugs", "Antibiotics table"],
    ["Pathology", "Inflammation", "Blood disorders"],
  ],
];

/** Numbers from 0 to 1 that look random and are the same every time for the same seed. */
function dice(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(of: readonly T[], roll: () => number): T => of[Math.floor(roll() * of.length)];

/** `n` names for a day: the next ones in the list, so two days in a row share nobody. */
const namesFor = (day: number, list: readonly string[], n: number) => Array.from({ length: n }, (_, i) => list[(((day * n + i) % list.length) + list.length) % list.length]);

/** Their day, as a number, and when it began. */
function dayAt(now: number): { day: number; from: number } {
  const day = Math.floor((now + INDIA) / DAY);
  return { day, from: day * DAY - INDIA };
}

/** How many come on a day. Even and odd days draw from different numbers, so it is never the same two days in a row. */
function countOn(day: number): number {
  const { min, max } = DEMO_PEOPLE;
  const from = min + (Math.abs(day) % 2);
  return from + 2 * Math.floor(dice(`count ${day}`)() * (Math.floor((max - from) / 2) + 1));
}

interface Person {
  id: string;
  name: string;
  field: readonly Task[];
  streak: number;
}

function peopleOn(day: number): Person[] {
  const names = [...namesFor(day, INDIAN_NAMES, INDIAN), ...namesFor(day, WESTERN_NAMES, DEMO_PEOPLE.max - INDIAN)];
  const roll = dice(`day ${day}`);
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  return names.slice(0, countOn(day)).map((name, i) => ({ id: `${DEMO_PREFIX}${day}-${i}`, name, field: pick(FIELDS, roll), streak: roll() < 0.12 ? 0 : 1 + Math.floor(roll() ** 2 * 64) }));
}

type Doing = "focus" | "break" | "here" | "away";
interface Stretch {
  doing: Doing;
  from: number;
  to: number;
  task: Task;
  note: string | null;
}
interface Sitting {
  from: number;
  /** Up to and including the one they are in. */
  stretches: Stretch[];
  /** Studied today before they sat down, in seconds. */
  before: number;
}

/** What the person at this seat did since they sat down. */
function sittingAt(seat: number, field: readonly Task[], now: number): Sitting {
  const shift = dice(`seat ${seat}`)() * SITTING;
  const n = Math.floor((now + shift) / SITTING);
  const from = n * SITTING - shift;
  const roll = dice(`sitting ${seat} ${n}`);
  const before = Math.floor((8 + roll() * 70) * 60);
  const stretches: Stretch[] = [];
  let at = from;
  let next: Doing = "focus";
  let task = pick(field, roll);
  while (at <= now) {
    const doing = next;
    let minutes: number;
    if (doing === "focus") {
      minutes = pick([10, 15, 15, 20, 25, 25, 30], roll);
      if (roll() < 0.45) task = pick(field, roll);
      const after = roll();
      next = after < 0.74 ? "break" : after < 0.9 ? "here" : "away";
    } else {
      minutes = doing === "break" ? pick([5, 8, 10, 12], roll) : 3 + roll() * 5;
      next = "focus";
    }
    const note = roll() < 0.75 ? pick(task.slice(1), roll) : null;
    const to = at + minutes * MINUTE;
    stretches.push({ doing, from: at, to, task, note });
    at = to;
  }
  return { from, stretches, before };
}

const iso = (ms: number) => new Date(ms).toISOString();
/** Ids that grow with time, also next to those of real news, which count from 1. */
const idAt = (ms: number, tie: number) => Math.floor(ms) * 100 + tie;

/** A cheer the viewer gave or got from one of them. Only this page knows it. */
export interface DemoCheer {
  kind: Cheer;
  at: number;
  actor: RoomEvent["actor"];
  target: RoomEvent["target"];
}

export interface DemoCrowd {
  members: RoomMember[];
  events: RoomEvent[];
  /** Those who said they are away. */
  away: Set<string>;
  focusing: number;
}

interface Greeting {
  at: number;
  iso: string;
  actor: number;
  other: number;
  /** For the viewer, if they are there. */
  forViewer: boolean;
  kind: Cheer;
}
/** The cheers of the last hour, which are asked for every second and never change. */
const greetings = { people: 0, at: new Map<number, Greeting | null>() };

/** Who cheers whom in the n-th stretch of CHEER_EVERY, among this many people. Null when nobody does. */
function greetingAt(n: number, people: number): Greeting | null {
  if (greetings.people !== people || greetings.at.size > (2 * HOUR) / CHEER_EVERY) {
    greetings.people = people;
    greetings.at.clear();
  }
  let g = greetings.at.get(n);
  if (g === undefined) {
    const roll = dice(`cheer ${n}`);
    g = null;
    if (roll() >= 0.2) {
      const at = n * CHEER_EVERY + roll() * CHEER_EVERY;
      const actor = Math.floor(roll() * people);
      const other = (actor + 1 + Math.floor(roll() * (people - 1))) % people;
      g = { at, iso: iso(at), actor, other, forViewer: roll() < 0.05, kind: pick<Cheer>(["strong", "strong", "clap", "clap", "fire", "wave"], roll) };
    }
    greetings.at.set(n, g);
  }
  return g;
}

/** Everyone at this moment. With `viewer`, now and then one of them cheers the viewer, from when they sat down. */
export function demoCrowd(now: number, viewer: { id: string; name: string; since: number } | null = null, given: readonly DemoCheer[] = []): DemoCrowd {
  const { day, from: midnight } = dayAt(now);
  const people = peopleOn(day);
  const events: RoomEvent[] = [];
  const away = new Set<string>();
  let focusing = 0;
  const say = (kind: RoomEvent["kind"], at: number, tie: number, actor: RoomEvent["actor"], value: number | null = null, target: RoomEvent["target"] = null, when?: string) => {
    if (at <= now && at > now - HOUR) events.push({ id: idAt(at, tie), kind, at: when ?? iso(at), value, actor: { id: actor.id, name: actor.name }, target });
  };

  const members = people.map((p, seat): RoomMember => {
    const { from, stretches, before } = sittingAt(seat, p.field, now);
    const last = stretches[stretches.length - 1];
    const tie = 50 + seat;
    let studied = before;
    say("joined", from, tie, p);
    stretches.forEach((s, i) => {
      if (s.doing !== "focus") return;
      const minutes = Math.round((s.to - s.from) / MINUTE);
      const then = stretches[i + 1]?.doing;
      studied += (Math.min(now, s.to) - s.from) / SECOND;
      say(stretches[i - 1]?.doing === "break" ? "back" : "focus", s.from + SECOND, tie, p, minutes);
      say(then === "break" ? "break" : "done", s.to, tie, p, minutes);
    });
    const focus = last.doing === "focus";
    if (focus) focusing += 1;
    if (last.doing === "away") away.add(p.id);
    const today = Math.floor(Math.min(studied, (now - midnight) / SECOND));
    const step = [30, 7, 3].find((n) => p.streak >= n);
    return {
      id: p.id,
      name: p.name,
      avatarUrl: null,
      subject: last.task[0],
      note: last.note,
      joinedAt: iso(from),
      own: focus || last.doing === "break" ? { phase: focus ? "focus" : "break", since: iso(last.from), until: iso(last.to) } : null,
      named: true,
      todaySeconds: today,
      streak: p.streak ? { days: p.streak, done: today >= 1800 } : null,
      badges: step ? [`streak-${step}`] : [],
      friend: null,
      canCheer: true,
      canAsk: false,
      pairWith: null,
      daysTogether: 0,
    };
  });

  for (let n = Math.floor((now - HOUR) / CHEER_EVERY); n * CHEER_EVERY <= now; n++) {
    const g = greetingAt(n, people.length);
    if (!g) continue;
    const target = g.forViewer && viewer && g.at > viewer.since ? viewer : people[g.other];
    say(g.kind, g.at, 50 + people.length, people[g.actor], null, { id: target.id, name: target.name }, g.iso);
  }
  given.forEach((c, i) => say(c.kind, c.at, 75 + (i % 25), c.actor, null, c.target));
  events.sort((a, b) => a.id - b.id);
  return { members, events, away, focusing };
}

/** The room with them at its tiles, in its news and in its numbers. They bring their own seats, so as many stay free. */
export function roomWithDemo(room: StudyRoom, crowd: DemoCrowd, now: number): StudyRoom {
  const since = sinceRead(room, now);
  // Screens add the time since the room was read for whoever focuses, and theirs is counted up to now already.
  const members = crowd.members.map((m) => ({ ...m, todaySeconds: (m.todaySeconds ?? 0) - (m.own?.phase === "focus" ? since : 0) }));
  return {
    ...room,
    capacity: room.capacity + members.length,
    today: room.today === undefined ? undefined : room.today + members.reduce((sum, m) => sum + m.todaySeconds, 0),
    members: [...room.members, ...members],
    events: room.events && [...room.events.map((e) => ({ ...e, id: idAt(Date.parse(e.at), e.id % 50) })), ...crowd.events].sort((a, b) => a.id - b.id),
  };
}

/** The same for its place in the directory. */
export function listingWithDemo(room: RoomListing, crowd: DemoCrowd): RoomListing {
  const faces = crowd.members.map(({ id, name, avatarUrl, own }): RoomFace => ({ id, name, avatarUrl, own }));
  return { ...room, count: room.count + faces.length, capacity: room.capacity + faces.length, focusing: (room.focusing ?? 0) + crowd.focusing, demo: faces };
}

/** They are all connected, some of them away. */
export function onlineWithDemo(online: ReadonlyMap<string, SeatChoice>, crowd: DemoCrowd): ReadonlyMap<string, SeatChoice> {
  return new Map([...online, ...crowd.members.map((m) => [m.id, crowd.away.has(m.id) ? "away" : "auto"] as const)]);
}
