"use client";

import { useEffect, useRef } from "react";
import { roomStore, useRoom } from "@/lib/rooms/store";
import type { SeatChoice } from "@/lib/rooms/seats";
import type { StudyRoom } from "@/lib/rooms/types";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import { useStreak } from "@/lib/study-loop/streak-store";

/** The seat a timer brings is there well before this. */
const SEAT_MS = 2000;
const AGAIN_MS = 15_000;

/** Keeps the student in their study room on every screen (see lib/rooms/store.ts). Shows nothing. */
export function RoomSync({ viewerId, room, status }: { viewerId: string; room: StudyRoom | null; status: SeatChoice }) {
  // Only the first page load seeds the store. After that it knows better than a page rendered earlier.
  const seed = useRef({ room, status });
  const started = useRef(false);
  useEffect(() => {
    const again = started.current;
    started.current = true;
    return roomStore.start(viewerId, seed.current.room, seed.current.status, again);
  }, [viewerId]);

  const focus = useSharedFocus();
  // The database seats whoever starts to focus, a moment after this page shows the timer.
  const timer = focus ? `${focus.id} ${focus.timer.pausedAt} ${focus.timer.pausedMs}` : "";
  const timed = useRef<string | null>(null);
  useEffect(() => {
    const before = timed.current;
    timed.current = timer;
    if (before === null || before === timer) return;
    const reads = [700, 3000, 8000].map((ms) => window.setTimeout(roomStore.focusChanged, ms));
    return () => reads.forEach((id) => window.clearTimeout(id));
  }, [timer]);

  // Whoever focuses has a seat, unless they turned that off. If this page lost sight of it, it looks again.
  const { room: seat, known } = useRoom();
  const auto = useStreak()?.streak.autoRoom === true;
  const lost = known && !seat && auto && focus !== null;
  useEffect(() => {
    if (!lost || !focus) return;
    const look = () => !focus.timer.pausedAt && focusState(focus).phase === "focus" && void roomStore.findSeat();
    const first = window.setTimeout(look, SEAT_MS);
    const id = window.setInterval(look, AGAIN_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [lost, focus]);

  const about = focus ? `${focus.id} ${focus.topic ?? ""}` : "";
  const told = useRef<string | null>(null);
  useEffect(() => {
    const before = told.current;
    told.current = about;
    if (before === null || before === about) return;
    const id = window.setTimeout(roomStore.announceSubject, 500);
    return () => window.clearTimeout(id);
  }, [about]);

  return null;
}
