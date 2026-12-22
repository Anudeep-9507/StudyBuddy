"use client";

import { useEffect, useRef } from "react";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import type { StudyRoom } from "@/lib/rooms/types";
import { useServerClock } from "@/lib/study-loop/clock";
import { useSharedFocus } from "@/lib/study-loop/focus-store";

/** Keeps the student in their study room on every screen (see lib/rooms/store.ts). Shows nothing. */
export function RoomSync({ viewerId, room }: { viewerId: string; room: StudyRoom | null }) {
  // Only the first page load seeds the store. After that it knows better than a page rendered earlier.
  const seed = useRef(room);
  useEffect(() => roomStore.start(viewerId, seed.current), [viewerId]);

  const focus = useSharedFocus();
  const about = focus ? `${focus.id} ${focus.topic ?? ""}` : "";
  const told = useRef<string | null>(null);
  useEffect(() => {
    const before = told.current;
    told.current = about;
    if (before === null || before === about) return;
    const id = window.setTimeout(roomStore.announceSubject, 500);
    return () => window.clearTimeout(id);
  }, [about]);

  const seated = useRoom().room !== null;
  return seated ? <BreakEnds /> : null;
}

/** A break the student took on their own ends when the room moves on, so nobody stays "on break" by accident. */
function BreakEnds() {
  const { room, mine } = useRoom();
  const now = useServerClock();
  const key = room && now !== null ? roomClock(room.timer, now).key : null;
  const last = useRef(key);
  useEffect(() => {
    const moved = last.current !== null && key !== null && last.current !== key;
    last.current = key;
    if (moved && mine === "break") roomStore.say("auto");
  }, [key, mine]);
  return null;
}
