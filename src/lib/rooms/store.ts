"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { serverClock } from "@/lib/study-loop/clock";
import { roomsApi, type TimerAction } from "./api";
import { openChannel, type OpenChannel } from "./channel";
import { readMyRoom } from "./reads";
import { readChoice, type SeatChoice } from "./seats";
import { newerTimer, type RoomTimer } from "./timer";
import type { RoomSettings, StudyRoom } from "./types";

/**
 * The room the student sits in, shared by every screen, so they stay in it while they use the rest of the app.
 *
 *  - The database holds the seats, desk notes and timer. They are read again when the room says so.
 *  - The Realtime channel "room:<id>" says who is connected (Presence) and carries "members", "room" and "timer"
 *    broadcasts, which only the database can send.
 *  - The seat is a lease. It is renewed every two minutes, and picked up again after a lost connection.
 */
export type RoomLink = "connecting" | "live" | "reconnecting";

export interface RoomState {
  room: StudyRoom | null;
  link: RoomLink;
  /** Who is connected, and what they say they're doing. */
  online: ReadonlyMap<string, SeatChoice>;
  mine: SeatChoice;
  /** Why the student is no longer in the room, when it wasn't their doing. */
  notice: string | null;
}

const RENEW_MS = 2 * 60_000;
const EMPTY: RoomState = { room: null, link: "connecting", online: new Map(), mine: "auto", notice: null };

let state = EMPTY;
let viewerId: string | null = null;
let channel: OpenChannel | null = null;
let renewal: number | undefined;
let reload: number | undefined;
/** The newest read wins: an answer to an older one is dropped. */
let reading = 0;
const listeners = new Set<() => void>();

function set(patch: Partial<RoomState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRoom(): RoomState {
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}

/** Shows a room, moving the connection to it when it isn't the one already open. */
function show(room: StudyRoom | null, notice: string | null = null) {
  const before = state.room;
  if (room && before?.id === room.id) {
    set({ room: { ...room, timer: newerTimer(before.timer, room.timer) } });
    return;
  }
  disconnect();
  set({ ...EMPTY, room, notice });
  if (room) connect(room.id);
}

function disconnect() {
  window.clearInterval(renewal);
  window.clearTimeout(reload);
  channel?.close();
  channel = null;
}

function connect(roomId: string) {
  if (!viewerId) return;
  channel = openChannel(
    `room:${roomId}`,
    { presence: { key: viewerId } },
    (ch) => {
      const current = () => channel?.current === ch;
      ch.on("presence", { event: "sync" }, () => {
        if (!current()) return;
        const online = new Map<string, SeatChoice>();
        // One entry per tab or device; the last one to say something counts.
        for (const [id, tabs] of Object.entries(ch.presenceState<{ status: unknown; at: number }>())) {
          const last = tabs.reduce((a, b) => ((b.at ?? 0) > (a.at ?? 0) ? b : a));
          online.set(id, readChoice(last.status));
        }
        set({ online });
      })
        .on("broadcast", { event: "members" }, () => current() && readSoon())
        .on("broadcast", { event: "room" }, () => current() && readSoon())
        .on("broadcast", { event: "timer" }, ({ payload }) => {
          if (current() && state.room) set({ room: { ...state.room, timer: newerTimer(state.room.timer, payload as RoomTimer) } });
        });
    },
    (joined) => {
      if (joined) {
        set({ link: "live" });
        sayStatus();
        // Whatever was said while the connection was down.
        void renew();
      } else set({ link: state.link === "connecting" ? "connecting" : "reconnecting", online: new Map() });
    },
  );
  renewal = window.setInterval(() => void renew(), RENEW_MS);
}

function sayStatus() {
  if (state.link === "live") void channel?.current?.track({ status: state.mine, at: serverClock.now() });
}

/** Several people can come and go at once: one read answers for all of them. */
function readSoon() {
  window.clearTimeout(reload);
  reload = window.setTimeout(() => void read(), 150);
}

async function read() {
  const mine = ++reading;
  try {
    const { room, now } = await readMyRoom(createClient());
    if (mine !== reading) return;
    if (now !== null) serverClock.sync(now);
    if (room) show(room);
    else if (state.room) await renew();
  } catch {
    // Still offline: the next renewal or reconnection reads again.
  }
}

/** Keeps the seat, takes it back when it ran out, or finds out where the student went. */
async function renew() {
  const held = state.room;
  if (!held) return;
  const still = () => state.room?.id === held.id;
  try {
    const seat = await roomsApi.keepSeat(held.id);
    if (!still()) return;
    if (seat === "kept") return void (await read());
    const mine = ++reading;
    const elsewhere = (await readMyRoom(createClient())).room;
    if (mine !== reading || !still()) return;
    if (elsewhere || seat !== "lapsed") {
      show(elsewhere, seat === "gone" ? `${held.name} was closed.` : null);
      return;
    }
    try {
      await roomsApi.join({ id: held.id });
    } catch (e) {
      if (still() && navigator.onLine) show(null, `You lost your seat in ${held.name}. ${(e as Error).message}`);
      return;
    }
    if (still()) await read();
  } catch {
    // Still offline.
  }
}

/** Reads the room right after the student did something, and lets the caller hear about a failure. */
async function readNow() {
  const mine = ++reading;
  const { room, now } = await readMyRoom(createClient());
  if (mine !== reading) return;
  if (now !== null) serverClock.sync(now);
  show(room);
}

export const roomStore = {
  /** Starts from what the server rendered. Returns how to stop, for when the student signs out. */
  start(viewer: string, room: StudyRoom | null) {
    viewerId = viewer;
    show(room);
    const back = () => document.visibilityState === "visible" && void renew();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      disconnect();
      viewerId = null;
      reading += 1;
      set(EMPTY);
    };
  },
  async join(to: { id: string } | { code: string }) {
    await roomsApi.join(to);
    await readNow();
  },
  async create(settings: RoomSettings) {
    await roomsApi.create(settings);
    await readNow();
  },
  async leave() {
    await roomsApi.leave();
    reading += 1;
    show(null);
  },
  async change(settings: RoomSettings) {
    if (!state.room) return;
    await roomsApi.update(state.room.id, settings);
    await readNow();
  },
  async close() {
    if (!state.room) return;
    await roomsApi.close(state.room.id);
    reading += 1;
    show(null);
  },
  async timer(action: TimerAction) {
    const room = state.room;
    if (!room) return;
    const timer = await roomsApi.timer(room.id, action);
    if (state.room?.id === room.id) set({ room: { ...state.room, timer: newerTimer(state.room.timer, timer) } });
  },
  async desk(subject: string, note: string) {
    if (!state.room) return;
    await roomsApi.desk(state.room.id, subject, note);
    await readNow();
  },
  say(mine: SeatChoice) {
    if (mine === state.mine) return;
    set({ mine });
    sayStatus();
  },
  /** The student started or ended a focus session, which can change the subject on their tile. */
  announceSubject() {
    if (state.room) void roomsApi.keepSeat(state.room.id, true).catch(() => {});
  },
  dismissNotice() {
    if (state.notice) set({ notice: null });
  },
};
