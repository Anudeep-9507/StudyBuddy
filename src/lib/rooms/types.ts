import type { RoomPhase, RoomTimer } from "./timer";

/** The shapes the study room functions in the database return (see the study_rooms migration). */
export type RoomPrivacy = "public" | "private";

export interface RoomPerson {
  id: string;
  /** The display name they picked for rooms, else their first name. */
  name: string;
  avatarUrl: string | null;
}

/** Someone in a room of the directory. */
export interface RoomFace extends RoomPerson {
  /** As in RoomMember. Missing before the common_room migration. */
  own?: RoomMember["own"];
  /** The other room they are in. Null for whoever doesn't see their name. Missing before the moved_room_name migration. */
  room?: string | null;
}

export interface RoomMember extends RoomPerson {
  /** The subject of their running focus session, else the one they picked for their desk. */
  subject: string | null;
  note: string | null;
  joinedAt: string;
  /**
   * What their own focus timer is doing, since when and until when. Null when it is off. Missing before the
   * focus_rooms migration. Without `since` they don't show their time, and `until` is only how long this can be trusted.
   */
  own?: { phase: RoomPhase; since?: string; until: string } | null;
  /** Not heard from for some minutes, like a locked phone. This and `hereUntil` are missing before the quiet_phones migration. */
  quiet?: boolean;
  /** Without a connection, they still count as studying with the room until then. Null for someone who closed StudyBuddy. */
  hereUntil?: string | null;
  // From here on: missing before the lively_rooms migration, and null when they don't show it.
  /** False: shown as "Someone". */
  named?: boolean;
  /** Studied today, up to when the room was read. */
  todaySeconds?: number | null;
  streak?: { days: number; done: boolean } | null;
  /** The best first (see badges.ts). */
  badges?: string[];
  /** Cheers they got here in the last hours. */
  cheers?: number;
  friend?: "friends" | "asked" | "asking" | null;
  canCheer?: boolean;
  /** Whether they take pair and friend requests from you. */
  canAsk?: boolean;
  /** One of you blocked the other. */
  blocked?: boolean;
  /** Who they are paired with in this room. */
  pairWith?: string | null;
  /** Days of the last 30 on which you studied in one room at the same time. 0 for "Someone". */
  daysTogether?: number;
}

export type Cheer = "clap" | "fire" | "strong" | "wave";

/** Something that happened in the room. */
export interface RoomEvent {
  id: number;
  kind: "joined" | "focus" | "break" | "back" | "done" | "day" | "pair" | "sprint" | "sprint_done" | "host" | "nudge" | Cheer;
  at: string;
  /** Minutes for focus, done and sprint; the streak for day; how many made it for sprint_done. */
  value: number | null;
  actor: { id: string; name: string };
  target: { id: string; name: string } | null;
}

/** What the host sets for everyone in the room. */
export interface RoomRules {
  /** Nobody new gets in. */
  locked: boolean;
  reactions: boolean;
  timerBy: "host" | "everyone";
  invitesBy: "host" | "everyone";
}

/** A stretch of focus in a common room that everyone who joined tries to finish. */
export interface RoomSprint {
  id: string;
  minutes: number;
  startsAt: string;
  endsAt: string;
  finished: boolean;
  people: (RoomPerson & { madeIt: boolean | null })[];
}

/** The room you sit in. */
export interface StudyRoom {
  id: string;
  name: string;
  privacy: RoomPrivacy;
  capacity: number;
  /** Null for a common room: a public one without a host or a shared timer, where focusing seats people. */
  ownerId: string | null;
  /** Null when only the host invites. */
  inviteCode: string | null;
  timer: RoomTimer;
  members: RoomMember[];
  // From here on: missing before the lively_rooms migration.
  rules?: RoomRules;
  events?: RoomEvent[];
  /** Seconds everyone studied in this room today, added up, up to when it was read. */
  today?: number;
  /** Who you study side by side with, and for how many seconds both of you studied since. */
  pair?: { id: string; with: string; seconds: number } | null;
  /** Requests waiting for your answer. */
  pairAsks?: { id: string; from: string }[];
  /** People you asked in the last minutes. */
  pairAsked?: string[];
  sprint?: RoomSprint | null;
  /** What your next badges are counted from. */
  mine?: { streak: number; hours: number; sprints: number };
  /** When this was read, by the server's clock. */
  readAt?: number;
}

/** A room in the directory. */
export interface RoomListing {
  id: string;
  name: string;
  privacy: RoomPrivacy;
  capacity: number;
  timer: RoomTimer;
  /** You host it. */
  mine: boolean;
  /** A common room (see StudyRoom.ownerId). */
  hall?: boolean;
  /** You host it or have sat in it, so you can come back without a code. */
  known: boolean;
  /** The host lets nobody new in. */
  locked?: boolean;
  /** How many of them run their focus timer. */
  focusing?: number;
  count: number;
  /** Up to eight of the people in it, whoever focuses first. */
  faces: RoomFace[];
  /** Who is in another room but belongs to this common room, in the same way. Missing before the common_room_default migration, null for other rooms. */
  moved?: { count: number; focusing: number; /** You are one of them. */ you: boolean; faces: RoomFace[] } | null;
  /** Simulated people, added on this page (demo.ts), who are part of the counts here. */
  demo?: RoomFace[];
}

/** The room behind an invite, before the student has a seat in it. */
export interface RoomInvite extends Pick<RoomListing, "id" | "name" | "privacy" | "capacity" | "timer" | "mine" | "count" | "faces"> {
  /** The host's name in rooms. Null for a common room. */
  host: string | null;
  /** The student sits in it already. */
  seated: boolean;
  locked?: boolean;
}

/** An invite link that was opened. `room` is null when the code opens none, and undefined when it couldn't be read. */
export interface OpenedInvite {
  code: string;
  room: RoomInvite | null | undefined;
}

/** A friend's invite to the room they are in. */
export interface FriendInvite {
  id: string;
  from: string;
  room: string;
  code: string;
}

/** Where it opens. Its id makes a second invite to the same room a new address, which the router would otherwise show from memory. */
export const inviteHref = (i: FriendInvite): string => `/rooms?invite=${i.code}&from=${i.id}`;

export interface StudyMate {
  id: string;
  name: string;
  avatarUrl: string | null;
  state: "studying" | "break" | "away";
  subject: string | null;
  /** Null when they don't show it. */
  minutesToday: number | null;
  inRoom: boolean;
  /** Null when they aren't in a room, or it is a private one you don't know. */
  roomId: string | null;
  roomName: string | null;
}

/** Someone who can be, or is being, asked to be friends. */
export interface FriendProfile {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface FriendRequest {
  id: string;
  /** They asked you, rather than you them. */
  incoming: boolean;
  person: FriendProfile;
}

/** What the student sets for a room. */
export interface RoomSettings {
  name: string;
  privacy: RoomPrivacy;
  capacity: number;
  focusMinutes: number;
  breakMinutes: number;
}

export const ROOM_LIMITS = {
  name: 40,
  note: 80,
  capacity: { min: 2, max: 20 },
  focus: { min: 5, max: 180 },
  break: { min: 1, max: 60 },
} as const;

/** What is wrong with the settings, or null. The database checks the same limits. */
export function roomProblem(s: RoomSettings): string | null {
  const within = (n: number, { min, max }: { min: number; max: number }) => Number.isInteger(n) && n >= min && n <= max;
  if (!s.name.trim()) return "Give the room a name.";
  if (s.name.trim().length > ROOM_LIMITS.name) return `Keep the name under ${ROOM_LIMITS.name + 1} characters.`;
  if (!within(s.capacity, ROOM_LIMITS.capacity)) return "A room has 2 to 20 seats.";
  if (!within(s.focusMinutes, ROOM_LIMITS.focus)) return "Focus can be 5 to 180 minutes.";
  if (!within(s.breakMinutes, ROOM_LIMITS.break)) return "Breaks can be 1 to 60 minutes.";
  return null;
}

/** The code in what someone pasted: a bare code, or the whole invite link. */
export function inviteCodeFrom(text: string): string {
  const link = /[?&]invite=([^&#\s]+)/.exec(text);
  return (link ? link[1] : text).trim().toLowerCase();
}
