"use client";

import { useMemo, useState } from "react";
import { serverClock } from "@/lib/study-loop/clock";
import { demoCrowd, listingWithDemo, onlineWithDemo, roomWithDemo, type DemoCheer } from "./demo";
import { isDemo } from "./demo-id";
import { commonRoom } from "./lively";
import type { SeatChoice } from "./seats";
import type { Cheer, RoomListing, StudyRoom } from "./types";

interface Seen {
  /** An admin has them on for everyone (Lobby.demo). */
  shown: boolean;
  room: StudyRoom | null;
  rooms: RoomListing[] | null;
  online: ReadonlyMap<string, SeatChoice>;
}

/** Someone cheered answers after this long, most of the time. */
const ANSWER_MS = [3000, 9000] as const;
const ANSWERS: Cheer[] = ["wave", "clap", "strong"];

/**
 * The rooms with the simulated people in the common room, for everything a screen shows. The store and the database know
 * nothing of them, so whatever is sent or decided goes by the real room.
 */
export function useDemoPeople({ shown, room, rooms, online }: Seen, viewerId: string, now: number | null) {
  const [given, setGiven] = useState<DemoCheer[]>([]);
  const mine = room?.members.find((m) => m.id === viewerId);
  const me = mine?.name;
  const since = mine ? Date.parse(mine.joinedAt) : 0;

  const seen = useMemo(() => {
    const none = { room, rooms, online, count: 0 };
    if (!shown || now === null) return none;
    const hall = room?.ownerId === null;
    const common = hall ? room.id : commonRoom(rooms ?? [])?.id;
    if (!common) return none;
    const crowd = demoCrowd(now, hall && me ? { id: viewerId, name: me, since } : null, given);
    return {
      room: hall ? roomWithDemo(room, crowd, now) : room,
      rooms: rooms?.map((r) => (r.id === common ? listingWithDemo(r, crowd) : r)) ?? null,
      online: hall && online.size > 0 ? onlineWithDemo(online, crowd) : online,
      count: crowd.members.length,
    };
  }, [shown, now, room, rooms, online, me, since, viewerId, given]);

  /** A cheer for one of them, or for everyone, which stays on this page. Some answer. `sent`: the room has it already, for its real people. */
  function cheer(kind: Cheer, to?: string, sent = false) {
    if (!me) return;
    const at = serverClock.now();
    const you = { id: viewerId, name: me };
    const people = (seen.room?.members ?? []).filter((m) => isDemo(m.id)).map(({ id, name }) => ({ id, name }));
    const target = people.find((p) => p.id === to) ?? null;
    const answering = target ? (Math.random() < 0.75 ? [target] : []) : people.filter(() => Math.random() < 0.15);
    const answers = answering.map((actor): DemoCheer => ({
      kind: ANSWERS[Math.floor(Math.random() * ANSWERS.length)],
      at: at + ANSWER_MS[0] + Math.random() * (ANSWER_MS[1] - ANSWER_MS[0]),
      actor,
      target: you,
    }));
    setGiven((g) => [...g, ...(sent ? [] : [{ kind, at, actor: you, target }]), ...answers]);
  }

  return { ...seen, cheer };
}
