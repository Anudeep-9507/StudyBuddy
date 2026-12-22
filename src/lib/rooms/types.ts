import type { RoomTimer } from "./timer";

/** The shapes the study room functions in the database return (see the study_rooms migration). */
export type RoomPrivacy = "public" | "private";

export interface RoomPerson {
  id: string;
  /** First name. */
  name: string;
  avatarUrl: string | null;
}

export interface RoomMember extends RoomPerson {
  /** The subject of their running focus session, else the one they picked for their desk. */
  subject: string | null;
  note: string | null;
  joinedAt: string;
}

/** The room you sit in. */
export interface StudyRoom {
  id: string;
  name: string;
  privacy: RoomPrivacy;
  capacity: number;
  ownerId: string;
  inviteCode: string;
  timer: RoomTimer;
  members: RoomMember[];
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
  /** You host it or have sat in it, so you can come back without a code. */
  known: boolean;
  count: number;
  /** Up to eight of the people in it. */
  faces: RoomPerson[];
}

export interface StudyMate {
  id: string;
  name: string;
  avatarUrl: string | null;
  state: "studying" | "break" | "away";
  subject: string | null;
  minutesToday: number;
  inRoom: boolean;
  /** Null when they aren't in a room, or it is a private one you don't know. */
  roomId: string | null;
  roomName: string | null;
}

export interface FriendRequest {
  id: string;
  /** They asked you, rather than you them. */
  incoming: boolean;
  person: { id: string; name: string; username: string | null; avatarUrl: string | null };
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
