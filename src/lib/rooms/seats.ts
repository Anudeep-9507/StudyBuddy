import type { Presence } from "@/components/ui";
import type { RoomClock } from "./timer";
import type { RoomMember } from "./types";

/** What a person says about themselves, shared through Realtime Presence. "auto" goes with the room's timer. */
export type SeatChoice = "auto" | "break" | "away";
export type SeatStatus = "focus" | "break" | "paused" | "ready" | "away" | "offline";

/** Reads a presence payload. It comes from another browser, so anything unknown counts as "auto". */
export function readChoice(status: unknown): SeatChoice {
  return status === "break" || status === "away" ? status : "auto";
}

/** `choice` is undefined for someone whose connection is gone but whose seat is still held. */
export function seatStatus(choice: SeatChoice | undefined, clock: RoomClock): SeatStatus {
  if (!choice) return "offline";
  if (choice !== "auto") return choice;
  if (clock.state === "idle") return "ready";
  if (clock.state === "paused") return "paused";
  return clock.phase;
}

export const SEAT_LABEL: Record<SeatStatus, string> = {
  focus: "Focusing",
  break: "On break",
  paused: "Timer paused",
  ready: "Ready to start",
  away: "Away",
  offline: "Offline",
};

/** The avatar ring for each status. */
export const SEAT_RING: Record<SeatStatus, Presence | undefined> = {
  focus: "studying",
  break: "break",
  paused: undefined,
  ready: undefined,
  away: "away",
  offline: "away",
};

/** The host runs the timer; while the host isn't in the room, anyone there can. */
export function canRunTimer(room: { ownerId: string; members: RoomMember[] }, viewerId: string): boolean {
  return room.ownerId === viewerId || !room.members.some((m) => m.id === room.ownerId);
}
