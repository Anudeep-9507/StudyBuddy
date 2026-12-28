import type { IconName } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { isDemo } from "./demo-id";
import { ownPhase, SEAT_LABEL, type SeatStatus } from "./seats";
import type { Cheer, RoomEvent, RoomFace, RoomListing, RoomMember, RoomSprint, StudyRoom } from "./types";

/** What makes a room feel shared, worked out from what the database says happened. Nothing here is made up. */

export const CHEERS: Record<Cheer, { icon: IconName; label: string }> = {
  wave: { icon: "wave", label: "Hi" },
  clap: { icon: "clap", label: "Nice work" },
  strong: { icon: "strong", label: "Keep going" },
  fire: { icon: "flame", label: "On fire" },
};

export const isCheer = (kind: RoomEvent["kind"]): kind is Cheer => kind in CHEERS;

/** The cheers each person got here, by kind. The room keeps an hour of news, so it is what they got in the last hour. */
export function cheersFor(events: RoomEvent[] = []): Map<string, Partial<Record<Cheer, number>>> {
  const got = new Map<string, Partial<Record<Cheer, number>>>();
  for (const { kind, actor, target } of events) {
    // What a simulated person sent a real one shows, but isn't counted.
    if (!target || !isCheer(kind) || (isDemo(actor.id) && !isDemo(target.id))) continue;
    const mine = got.get(target.id) ?? {};
    mine[kind] = (mine[kind] ?? 0) + 1;
    got.set(target.id, mine);
  }
  return got;
}

// ---------------------------------------------------------------- time

/** Seconds since the room was read, for numbers that go on counting while someone focuses. */
export const sinceRead = (room: StudyRoom, now: number): number => Math.max(0, (now - (room.readAt ?? now)) / 1000);

/** Seconds everyone studied here today, up to now. */
export function togetherSeconds(room: StudyRoom, focusing: number, now: number): number {
  return Math.floor((room.today ?? 0) + focusing * sinceRead(room, now));
}

/** "3h 04m 09s", "4m 09s": a total that can be watched. */
export function formatTotal(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return h ? `${h}h ${two(m)}m ${two(seconds % 60)}s` : `${m}m ${two(seconds % 60)}s`;
}

const HOURS = [1, 2, 5, 10, 25, 50, 100];

/** The last mark the room passed today and the one it is heading for, in hours. After 100, every 100. */
export function milestone(seconds: number): { reached: number; next: number; progress: number } {
  const hours = seconds / 3600;
  const next = HOURS.find((h) => h > hours) ?? (Math.floor(hours / 100) + 1) * 100;
  const reached = [...HOURS].reverse().find((h) => h <= hours && h < next) ?? 0;
  const from = hours >= 100 ? next - 100 : reached;
  return { reached: from, next, progress: ((hours - from) / (next - from)) * 100 };
}

export const hoursLabel = (hours: number) => `${hours} ${hours === 1 ? "hour" : "hours"}`;

// ---------------------------------------------------------------- people

/** "Maya", "Maya and Ravi", "Maya, Ravi and 2 others". People who don't show their name are counted. */
export function peopleNames(people: { name: string; named?: boolean }[]): string {
  const shown = people.filter((p) => p.named !== false).slice(0, 2);
  const rest = people.length - shown.length;
  if (!shown.length) return people.length === 1 ? "Someone" : `${people.length} people`;
  if (!rest) return shown.map((p) => p.name).join(" and ");
  return `${shown.map((p) => p.name).join(", ")} and ${rest} ${rest === 1 ? "other" : "others"}`;
}

/** The one line that greets someone: who they know here, who is at it, or that they are the first. */
export function greeting(room: StudyRoom, viewerId: string, focusing: ReadonlySet<string>): string {
  const others = room.members.filter((m) => m.id !== viewerId);
  if (!others.length) {
    return (room.today ?? 0) >= 60 ? "The others have left for now. What you add still counts for the room." : "You\u2019re the first one here today. The next person will find a light on.";
  }
  const busy = others.filter((m) => focusing.has(m.id));
  const known = [...others].filter((m) => (m.daysTogether ?? 0) >= 2).sort((a, b) => (b.daysTogether ?? 0) - (a.daysTogether ?? 0))[0];
  if (known) return `${known.name} is here too. You\u2019ve studied together on ${known.daysTogether} days in the last month.`;
  if (busy.length) {
    const names = peopleNames(busy);
    return focusing.has(viewerId) ? `${names} ${busy.length === 1 ? "is" : "are"} focusing along with you.` : `${names} ${busy.length === 1 ? "is" : "are"} focusing right now. Join in?`;
  }
  const here = `${peopleNames(others)} ${others.length === 1 ? "is" : "are"} here`;
  return focusing.has(viewerId) ? `${here}, and you\u2019re the one who got going.` : `${here}. Someone has to start.`;
}

/** You first, then who you're paired with, then study mates, then as they came in. */
export function seatOrder(room: StudyRoom, viewerId: string): RoomMember[] {
  const rank = (m: RoomMember) => (m.id === viewerId ? 0 : m.id === room.pair?.with ? 1 : m.friend === "friends" ? 2 : 3);
  return room.members.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map(({ m }) => m);
}

/** Minutes into the focus or break they are in, or null when they don't show it. */
export function minutesIn(member: Pick<RoomMember, "own">, status: SeatStatus | null, now: number): number | null {
  const own = member.own;
  if (!own?.since || own.phase !== status) return null;
  return Math.max(0, Math.floor((now - Date.parse(own.since)) / 60_000));
}

/** Someone in a room you aren't in: what they do, and for how long when they show it. */
export function whatTheyDo(face: RoomFace, now: number | null): { status: SeatStatus | null; text: string | null } {
  if (face.own === undefined || now === null) return { status: null, text: null };
  const status = ownPhase(face.own, now) ?? "here";
  const minutes = minutesIn(face, status, now);
  return { status, text: `${SEAT_LABEL[status]}${minutes ? ` \u00b7 ${formatMinutes(minutes)}` : ""}` };
}

/** The common room to show: the one you moved from, else the one with the most people. Null before anyone ever focused. */
export function commonRoom(rooms: RoomListing[]): RoomListing | null {
  const rank = (r: RoomListing) => (r.moved?.you ? 1000 : 0) + r.count + (r.moved?.count ?? 0);
  return rooms.filter((r) => r.hall).sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

/** Everyone the common room shows: who sits in it, and who is in another room now (`away`). `shown` keeps one tile for "+n more". */
export function commonPeople(room: RoomListing | null | undefined, shown: number, seated = true) {
  const here = seated ? (room?.faces ?? []) : [];
  const count = (seated ? (room?.count ?? 0) : 0) + (room?.moved?.count ?? 0);
  const all = [...here.map((face) => ({ face, away: false })), ...(room?.moved?.faces ?? []).map((face) => ({ face, away: true }))];
  // Simulated people come last and only fill what is left. The count has them already.
  const demo = seated ? (room?.demo ?? []) : [];
  const people = [...all, ...demo.map((face) => ({ face, away: false }))].slice(0, Math.max(0, count > shown ? shown - 1 : shown));
  return { people, more: count - people.length, count, demo: demo.length, focusing: (seated ? (room?.focusing ?? 0) : 0) + (room?.moved?.focusing ?? 0) };
}

/** "3 people \u00b7 1 focusing". */
export const peopleLine = (count: number, focusing: number) =>
  count === 0 ? "Nobody is here right now" : `${count} ${count === 1 ? "person" : "people"}${focusing ? ` \u00b7 ${focusing} focusing` : ""}`;

/** 0 to 100 through the focus they are in, or null when they don't show it. */
export function focusProgress(member: RoomMember, now: number): number | null {
  const own = member.own;
  if (!own?.since || own.phase !== "focus") return null;
  const from = Date.parse(own.since);
  const to = Date.parse(own.until);
  return to > from ? Math.min(100, Math.max(0, ((now - from) / (to - from)) * 100)) : null;
}

// ---------------------------------------------------------------- news

export interface NewsItem {
  id: number;
  at: number;
  icon: IconName;
  text: string;
  /** A simulated person did it or got it. */
  demo?: string;
  /** The one-tap answer that fits: a cheer for whoever did it. */
  reply: { kind: Cheer; label: string; to: string } | null;
}

const REPLY: Partial<Record<RoomEvent["kind"], Cheer>> = { joined: "wave", focus: "strong", back: "strong", done: "clap", day: "fire", sprint_done: "clap" };
/** An answer to something longer ago would only puzzle. */
const REPLY_MS = 15 * 60_000;
const SAME_MS = 3 * 60_000;

/** The room's news, the newest first, with what belongs together in one line: up to `limit` lines of real people, and up to `demoLimit` of simulated ones. */
export function news(room: StudyRoom, viewerId: string, now: number, limit = 6, demoLimit = 0): NewsItem[] {
  const events = room.events ?? [];
  const here = new Map(room.members.map((m) => [m.id, m]));
  const items: NewsItem[] = [];
  const skip = new Set<number>();
  // The simulated people bring hundreds of events, and this runs every second: only what is asked for is worked out.
  const left = { real: limit, demo: demoLimit };
  for (let i = events.length - 1; i >= 0 && left.real + left.demo > 0; i--) {
    const e = events[i];
    if (skip.has(e.id)) continue;
    const demo = [e.actor.id, e.target?.id].find((id) => id !== undefined && isDemo(id));
    const kin = demo ? "demo" : "real";
    if (left[kin] === 0) continue;
    left[kin] -= 1;
    const near = (other: RoomEvent) => Date.parse(e.at) - Date.parse(other.at) < SAME_MS;
    let sat = false;
    let times = 1;
    for (let j = i - 1; j >= 0 && near(events[j]); j--) {
      const o = events[j];
      if (o.actor.id !== e.actor.id) continue;
      // Sitting down and starting is one thing.
      if (e.kind === "focus" && o.kind === "joined") {
        sat = true;
        skip.add(o.id);
      }
      // So are three cheers for the same person.
      if (isCheer(e.kind) && o.kind === e.kind && o.target?.id === e.target?.id) {
        times += 1;
        skip.add(o.id);
      }
    }
    const you = e.actor.id === viewerId;
    const actor = here.get(e.actor.id);
    // A cheer is answered with a cheer, once.
    const kind = isCheer(e.kind) && e.target?.id === viewerId ? "clap" : REPLY[e.kind];
    const answered = events.some((o) => o.id > e.id && o.actor.id === viewerId && o.target?.id === e.actor.id && isCheer(o.kind));
    items.push({
      id: e.id,
      at: Date.parse(e.at),
      icon: ICON[e.kind],
      text: say(e, viewerId, sat, times),
      demo,
      reply:
        kind && !you && actor?.canCheer && !answered && now - Date.parse(e.at) < REPLY_MS
          ? { kind, label: isCheer(e.kind) ? "Cheer back" : CHEERS[kind].label, to: e.actor.id }
          : null,
    });
  }
  return items;
}

/** What shows for a moment at someone's desk when it happens: cheers, and what they just did. Null for the rest. */
export function atDesk(e: RoomEvent): { at: string; icon: IconName; text: string } | null {
  const at = e.actor.id;
  const icon = ICON[e.kind];
  if (isCheer(e.kind)) return { at: e.target?.id ?? at, icon, text: e.target ? `${CHEERS[e.kind].label}, ${e.actor.name}` : CHEERS[e.kind].label };
  switch (e.kind) {
    case "focus":
      return { at, icon, text: e.value ? `Started ${e.value} min` : "Started focusing" };
    case "break":
      return { at, icon, text: "Taking a break" };
    case "back":
      return { at, icon, text: "Back at it" };
    case "done":
      return { at, icon, text: e.value ? `Finished ${e.value} min` : "Finished" };
    case "day":
      return e.value ? { at, icon, text: `${e.value}-day streak` } : null;
    case "sprint":
      return { at, icon, text: `${e.value} min sprint` };
    default:
      return null;
  }
}

const ICON: Record<RoomEvent["kind"], IconName> = {
  joined: "users",
  focus: "play",
  break: "coffee",
  back: "play",
  done: "circle-check",
  day: "flame",
  pair: "users",
  sprint: "flag",
  sprint_done: "trophy",
  host: "settings",
  nudge: "bell",
  wave: "wave",
  clap: "clap",
  strong: "strong",
  fire: "flame",
};

function say(e: RoomEvent, viewerId: string, sat: boolean, times: number): string {
  const you = e.actor.id === viewerId;
  const who = you ? "You" : e.actor.name;
  const to = !e.target ? "everyone" : e.target.id === viewerId ? "you" : e.target.name;
  const min = e.value ? `${e.value} min` : null;
  switch (e.kind) {
    case "joined":
      return `${who} sat down`;
    case "focus":
      return `${who} ${sat ? "sat down and " : ""}started ${min ?? "focusing"}`;
    case "break":
      return `${who} took a break`;
    case "back":
      return `${who} ${you ? "are" : "is"} back at it`;
    case "done":
      return `${who} finished ${min ?? "a session"}`;
    case "day":
      return `${who} kept ${you ? "your" : "their"} streak: ${e.value} ${e.value === 1 ? "day" : "days"}`;
    case "pair":
      return `${who} and ${to} are studying side by side`;
    case "sprint":
      return `${who} started a ${e.value} min sprint`;
    case "sprint_done":
      return e.value ? `Sprint done: ${e.value} made it` : "The sprint is over";
    case "host":
      return `${who} made ${to} the host`;
    case "nudge":
      return `${who} nudged ${to}`;
    default:
      return `${who} to ${to}: ${CHEERS[e.kind as Cheer].label}${times > 1 ? ` \u00d7${times}` : ""}`;
  }
}

/** "now", "4 min", "2h 05m". */
export const ago = (at: number, now: number) => {
  const m = Math.floor((now - at) / 60_000);
  return m < 1 ? "now" : m < 60 ? `${m} min` : formatMinutes(m);
};

/** Told later than this, it isn't news any more. */
const FRESH_MS = 5 * 60_000;
/** Cheers older than this came while the student was busy. */
const LIVE_MS = 20_000;

/**
 * What to tell the student about the events after `after`: the most personal first, and two things at most. It is asked
 * for only while they aren't focusing: what others send them during a focus waits for its end. On the Rooms screen
 * (`watching`) cheers and sprints show by themselves the moment they come.
 */
export function whatToSay(room: StudyRoom, viewerId: string, after: number, now: number, watching = false): string[] {
  const fresh = (room.events ?? []).filter((e) => e.id > after);
  const got = fresh.filter((e) => e.actor.id !== viewerId);
  const latest = (test: (e: RoomEvent) => boolean) => [...fresh].reverse().find((e) => now - Date.parse(e.at) < FRESH_MS && test(e));
  const forMe = (kind: RoomEvent["kind"]) => latest((e) => e.kind === kind && e.target?.id === viewerId);
  const said: string[] = [];

  const host = forMe("host");
  if (host) said.push(`${host.actor.name} made you the host of ${room.name}.`);
  const nudge = forMe("nudge");
  if (nudge) said.push(`${nudge.actor.name} nudged you. Ready for another round?`);

  const cheers = got.filter((e) => isCheer(e.kind) && e.target?.id === viewerId);
  if (cheers.length) {
    const from = [...new Map(cheers.map((e) => [e.actor.id, { name: e.actor.name, named: e.actor.name !== "Someone" }])).values()];
    if (now - Date.parse(cheers[0].at) > LIVE_MS) said.push(`While you were focusing, ${peopleNames(from).replace(/^Someone/, "someone")} cheered you on.`);
    else if (!watching) said.push(`${peopleNames(from)}: ${CHEERS[cheers.at(-1)!.kind as Cheer].label}`);
  }
  // Their yes to what the student asked.
  const pair = latest((e) => e.kind === "pair" && e.actor.id === viewerId);
  if (pair?.target) said.push(`You and ${pair.target.name} are studying side by side.`);
  const { sprint } = room;
  const open = !watching && sprint && now < Date.parse(sprint.startsAt) && !sprint.people.some((p) => p.id === viewerId);
  const start = open ? latest((e) => e.kind === "sprint" && e.actor.id !== viewerId) : undefined;
  if (start) said.push(`${start.actor.name} is starting a ${start.value} min sprint. Join in Rooms.`);
  return said.slice(0, 2);
}

/**
 * How many people cheered or nudged the student after event `after`. Several from one person are one, and simulated
 * people don't count.
 */
export function reactionsTo(room: Pick<StudyRoom, "events">, viewerId: string, after: number): number {
  const mine = (e: RoomEvent) => e.id > after && e.target?.id === viewerId && e.actor.id !== viewerId && !isDemo(e.actor.id) && (isCheer(e.kind) || e.kind === "nudge");
  return new Set((room.events ?? []).filter(mine).map((e) => e.actor.id)).size;
}

/** Who sat through the round of the shared timer that just ended, besides the student. */
export function roundCompany(room: StudyRoom, viewerId: string, there: (id: string) => boolean, now: number): { name: string; named?: boolean }[] {
  const from = now - room.timer.focusMinutes * 60_000;
  return room.members.filter((m) => m.id !== viewerId && !m.blocked && there(m.id) && Date.parse(m.joinedAt) <= from + 60_000);
}

// ---------------------------------------------------------------- sprints

export const SPRINT_MINUTES = [15, 25, 50] as const;
/** Who is in a sprint, as a sentence starts: the student first. */
export function sprintNames(people: RoomSprint["people"], viewerId: string): string {
  const mine = people.some((p) => p.id === viewerId) ? [{ name: "You" }] : [];
  return peopleNames([...mine, ...people.filter((p) => p.id !== viewerId).map((p) => ({ name: p.name, named: p.name !== "Someone" }))]);
}

/** How a finished sprint went, for someone who was in it. */
export function sprintResult(sprint: RoomSprint, viewerId: string): { made: boolean; text: string } {
  const made = sprint.people.filter((p) => p.madeIt);
  const others = made.filter((p) => p.id !== viewerId).map((p) => ({ name: p.name, named: p.name !== "Someone" }));
  if (made.length > others.length) return { made: true, text: others.length ? `Sprint done. You and ${peopleNames(others)} made it.` : `Sprint done. ${sprint.minutes} minutes, and you made it.` };
  return { made: false, text: others.length ? `Sprint over. ${peopleNames(others)} made it. Catch the next one.` : "The sprint is over. Catch the next one." };
}

/** Joining stays open this long after the start; the database allows the same. */
const JOIN_MS = 2 * 60_000;

export interface SprintNow {
  state: "soon" | "on" | "done";
  /** Seconds to the start or the end. */
  left: number;
  progress: number;
  joined: boolean;
  canJoin: boolean;
}

export function sprintNow(sprint: RoomSprint, viewerId: string, now: number): SprintNow {
  const from = Date.parse(sprint.startsAt);
  const to = Date.parse(sprint.endsAt);
  const joined = sprint.people.some((p) => p.id === viewerId);
  const state = now < from ? "soon" : now < to ? "on" : "done";
  return {
    state,
    left: Math.max(0, Math.ceil(((state === "soon" ? from : to) - now) / 1000)),
    progress: state === "soon" ? 0 : Math.min(100, ((now - from) / (to - from)) * 100),
    joined,
    canJoin: !joined && now < from + JOIN_MS,
  };
}
