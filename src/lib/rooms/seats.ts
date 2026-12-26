import type { Presence } from "@/components/ui";
import type { RoomClock, RoomPhase } from "./timer";
import type { RoomMember, StudyRoom } from "./types";

/** What a person says about themselves, shared through Realtime Presence. "auto" goes with the room's timer. */
export type SeatChoice = "auto" | "break" | "away";
export type SeatStatus = "focus" | "break" | "paused" | "ready" | "here" | "away" | "offline";

/** Reads a presence payload. It comes from another browser, so anything unknown counts as "auto". */
export function readChoice(status: unknown): SeatChoice {
  return status === "break" || status === "away" ? status : "auto";
}

/** What someone's own focus timer is doing now. */
export function ownPhase(own: RoomMember["own"], now: number): RoomPhase | null {
  return own && Date.parse(own.until) > now ? own.phase : null;
}

/**
 * `choice` is undefined for someone whose connection is gone but whose seat is still held. Their own timer goes before
 * the room's, and before a lost connection: a phone with its screen off is still on a desk with someone studying.
 */
export function seatStatus(choice: SeatChoice | undefined, clock: RoomClock, own: RoomPhase | null = null, hall = false): SeatStatus {
  if (choice && choice !== "auto") return choice;
  if (own) return own;
  if (!choice) return "offline";
  if (hall) return "here";
  if (clock.state === "idle") return "ready";
  if (clock.state === "paused") return "paused";
  return clock.phase;
}

export const SEAT_LABEL: Record<SeatStatus, string> = {
  focus: "Focusing",
  break: "On break",
  paused: "Timer paused",
  ready: "Ready to start",
  here: "Not focusing",
  away: "Away",
  offline: "Offline",
};

/** The avatar ring for each status. */
export const SEAT_RING: Record<SeatStatus, Presence | undefined> = {
  focus: "studying",
  break: "break",
  paused: undefined,
  ready: undefined,
  here: undefined,
  away: "away",
  offline: "away",
};

/** The host runs the timer; anyone can when the host lets them, or while the host isn't in the room or is quiet. */
export function canRunTimer(room: Pick<StudyRoom, "ownerId" | "members" | "rules">, viewerId: string): boolean {
  return room.rules?.timerBy === "everyone" || room.ownerId === viewerId || !room.members.some((m) => m.id === room.ownerId && !m.quiet);
}

/** A phone that was locked goes on with the room until its round is over (`hereUntil`), as in the database. */
export function choiceOf(m: Pick<RoomMember, "id" | "hereUntil">, online: ReadonlyMap<string, SeatChoice>, now: number): SeatChoice | undefined {
  return online.get(m.id) ?? (m.hereUntil && Date.parse(m.hereUntil) > now ? "auto" : undefined);
}

/** What everyone in the room is doing. Null until the room has answered: nobody is called offline before that. */
export function seatStatuses({
  room,
  clock,
  now,
  link,
  online,
  mine,
  viewerId,
}: {
  room: StudyRoom | null;
  clock: RoomClock | null;
  now: number | null;
  link: "connecting" | "live" | "reconnecting";
  online: ReadonlyMap<string, SeatChoice>;
  mine: SeatChoice;
  viewerId: string;
}): Map<string, SeatStatus | null> {
  const known = (you: boolean) => clock !== null && now !== null && (you || (link === "live" && online.size > 0));
  return new Map(
    (room?.members ?? []).map((m) => {
      const you = m.id === viewerId;
      return [m.id, known(you) ? seatStatus(you ? mine : choiceOf(m, online, now!), clock!, ownPhase(m.own, now!), room!.ownerId === null) : null];
    }),
  );
}
