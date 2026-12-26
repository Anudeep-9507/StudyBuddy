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
 *  - The Realtime channel "room:<id>" says who is connected (Presence) and carries "members", "room", "moment"
 *    (someone cheered, finished, paired up...) and "timer" broadcasts, which only the database can send.
 *  - What the student says they are doing is saved with the seat too, because only studying counts for their streak.
 *  - Starting the focus timer takes a seat by itself, in the database (seat_user() in the focus_rooms migration).
 *  - The seat is a lease. It is renewed every two minutes, and after a lost connection it is picked up again,
 *    or during a focus timer swapped for one in the common room (Anudeep).
 *  - Closing the page says so to the database, which gives the seat up 5 minutes later unless a page is back or still open.
 */
export type RoomLink = "connecting" | "live" | "reconnecting";

export interface RoomState {
  room: StudyRoom | null;
  /** False until it is clear whether they have a seat, so nobody is told to take one they already have. */
  known: boolean;
  link: RoomLink;
  /** Who is connected, and what they say they're doing. */
  online: ReadonlyMap<string, SeatChoice>;
  mine: SeatChoice;
  /** Why the student is no longer in the room, when it wasn't their doing. */
  notice: string | null;
}

const RENEW_MS = 2 * 60_000;
/** After another tab or device of theirs closed: long enough for its goodbye to arrive first. */
const STILL_HERE_MS = 3000;
const EMPTY: RoomState = { room: null, known: false, link: "connecting", online: new Map(), mine: "auto", notice: null };

let state = EMPTY;
/** When the student last said what they're doing. 0: this page only knows it from the database. */
let saidAt = 0;
/** What they said hasn't reached the database yet. */
let unsaved = false;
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
function show(room: StudyRoom | null, notice: string | null = null, status?: SeatChoice) {
  const before = state.room;
  if (room && before?.id === room.id) {
    set({ room: { ...room, timer: newerTimer(before.timer, room.timer) }, known: true });
    return;
  }
  disconnect();
  // A new seat starts out studying, whatever was said in it before.
  saidAt = status || !room ? 0 : serverClock.now();
  unsaved = room !== null && !status;
  set({ ...EMPTY, room, known: true, notice, mine: status ?? "auto" });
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
        let mine = state.mine;
        // One entry per tab or device; the last one to say something counts.
        for (const [id, tabs] of Object.entries(ch.presenceState<{ status: unknown; at: number }>())) {
          const last = tabs.reduce((a, b) => ((b.at ?? 0) > (a.at ?? 0) ? b : a));
          online.set(id, readChoice(last.status));
          // Said in another tab.
          if (id === viewerId && last.at > saidAt) {
            saidAt = last.at;
            mine = readChoice(last.status);
          }
        }
        set({ online, mine });
      })
        // Their room time stops counting when a page says goodbye, so one that is still open answers soon.
        .on("presence", { event: "leave" }, ({ key }) => {
          if (!current()) return;
          if (key === viewerId) window.setTimeout(() => void renew(), STILL_HERE_MS);
          // Closed, or a phone that was locked? The room knows.
          else readSoon();
        })
        .on("broadcast", { event: "members" }, () => current() && readSoon())
        .on("broadcast", { event: "room" }, () => current() && readSoon())
        .on("broadcast", { event: "moment" }, () => current() && readSoon())
        .on("broadcast", { event: "timer" }, ({ payload }) => {
          if (current() && state.room) set({ room: { ...state.room, timer: newerTimer(state.room.timer, payload as RoomTimer) } });
        });
    },
    (joined) => {
      if (joined) {
        set({ link: "live" });
        sayStatus();
        // Whatever was said while the connection was down, both ways.
        void renew();
      } else set({ link: state.link === "connecting" ? "connecting" : "reconnecting", online: new Map() });
    },
  );
  renewal = window.setInterval(() => void renew(), RENEW_MS);
}

function sayStatus() {
  if (state.link === "live") void channel?.current?.track({ status: state.mine, at: saidAt });
}

/** Several things can happen at once: one read answers for all of them. A full room doesn't read at the same instant. */
function readSoon() {
  window.clearTimeout(reload);
  reload = window.setTimeout(() => void read(), 150 + Math.random() * 250);
}

async function read() {
  const mine = ++reading;
  try {
    const { room, now } = await readMyRoom(createClient());
    if (mine !== reading) return;
    if (now !== null) serverClock.sync(now);
    if (room && (!state.room || state.room.id === room.id)) show(room);
    // Their seat is gone, or already somewhere else: this finds out why, to tell them.
    else if (state.room) await renew();
    else if (!state.known) set({ known: true });
  } catch {
    if (!state.known) set({ known: true });
    // Still offline: the next renewal or reconnection reads again.
  }
}

const awayNote = (from: string, to: string) => `You were away for a while and lost your seat in ${from}. You're in ${to} now.`;

/** Keeps the seat, takes it back when it ran out, or finds out where the student went. */
async function renew() {
  const held = state.room;
  if (!held) return;
  const status = unsaved ? state.mine : undefined;
  const still = () => state.room?.id === held.id;
  try {
    const seat = await roomsApi.keepSeat(held.id, { status });
    if (!still()) return;
    if (seat === "kept") {
      if (status === state.mine) unsaved = false;
      return void (await read());
    }
    const mine = ++reading;
    const elsewhere = (await readMyRoom(createClient())).room;
    if (mine !== reading || !still()) return;
    if (elsewhere || seat !== "lapsed") {
      const moved = seat === "lapsed" && elsewhere && elsewhere.id !== held.id;
      show(elsewhere, moved ? awayNote(held.name, elsewhere.name) : seat === "gone" ? `${held.name} was closed.` : seat === "removed" ? `The host removed you from ${held.name}.` : null);
      return;
    }
    const timer = await createClient().from("study_sessions").select("id").is("ended_at", null).maybeSingle();
    if (timer.error) return;
    try {
      if (timer.data) await roomsApi.joinAny();
      else await roomsApi.join({ id: held.id });
    } catch (e) {
      if (still() && navigator.onLine) show(null, `You lost your seat in ${held.name}. ${(e as Error).message}`);
      return;
    }
    if (!still()) return;
    if (!timer.data) return void (await read());
    await readNow();
    if (state.room && state.room.id !== held.id) set({ notice: awayNote(held.name, state.room.name) });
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

/** Development only: who the store runs for, for when a change to the code replaces it under an open page. */
const running = globalThis as { sbRoomViewer?: string | null };

export const roomStore = {
  /**
   * Starts from what the server rendered. Returns how to stop, for when the student signs out. `again`: the page was
   * rendered a while ago and this isn't its first start, so they may have sat down or moved since.
   */
  start(viewer: string, room: StudyRoom | null, status: SeatChoice, again = false) {
    viewerId = viewer;
    running.sbRoomViewer = viewer;
    if (room || !again) show(room, null, status);
    if (again) void read();
    const back = () => document.visibilityState === "visible" && void (state.room ? renew() : read());
    // "On break" and "Away" can't be picked any more (Anudeep). Whoever still has one would lose streak time to it.
    if (state.room) roomStore.say("auto");
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    const exit = () => state.room && navigator.sendBeacon("/api/rooms/exit");
    // A page kept by the browser's back button comes to life again without loading.
    const shown = (e: PageTransitionEvent) => e.persisted && void renew();
    window.addEventListener("pagehide", exit);
    window.addEventListener("pageshow", shown);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      window.removeEventListener("pagehide", exit);
      window.removeEventListener("pageshow", shown);
      disconnect();
      viewerId = null;
      running.sbRoomViewer = null;
      reading += 1;
      set(EMPTY);
    };
  },
  async join(to: { id: string } | { code: string }) {
    await roomsApi.join(to);
    await readNow();
  },
  async joinAny() {
    await roomsApi.joinAny();
    await readNow();
  },
  /** For someone who focuses while this page shows no seat: finds it, or takes one in the common room. */
  async findSeat() {
    if (!viewerId || state.room) return;
    await read();
    if (!viewerId || state.room) return;
    try {
      await roomStore.joinAny();
    } catch {
      // Offline, or no seat right now: RoomSync asks again.
    }
  },
  async create(settings: RoomSettings) {
    await roomsApi.create(settings);
    await readNow();
  },
  async leave() {
    await roomsApi.leave();
    // Someone who is focusing gets a seat elsewhere.
    await readNow();
  },
  async change(settings: RoomSettings) {
    if (!state.room) return;
    await roomsApi.update(state.room.id, settings);
    await readNow();
  },
  async close() {
    if (!state.room) return;
    await roomsApi.close(state.room.id);
    // Someone who is focusing gets a seat elsewhere.
    await readNow();
  },
  async timer(action: TimerAction) {
    const room = state.room;
    if (!room) return;
    const timer = await roomsApi.timer(room.id, action);
    if (state.room?.id === room.id) set({ room: { ...state.room, timer: newerTimer(state.room.timer, timer) } });
  },
  /** Runs a change in the room and shows what came of it. */
  async act(change: () => Promise<unknown>) {
    await change();
    await readNow();
  },
  async desk(subject: string, note: string) {
    if (!state.room) return;
    await roomsApi.desk(state.room.id, subject, note);
    await readNow();
  },
  say(mine: SeatChoice) {
    if (mine === state.mine) return;
    saidAt = serverClock.now();
    unsaved = true;
    set({ mine });
    sayStatus();
    // Saved as well, since time away or on a break doesn’t count for the streak. If that fails, the next renewal does it.
    void renew();
  },
  /** The focus timer started, stopped or paused. Starting it takes a seat in the database, so the room is read again. */
  focusChanged() {
    if (viewerId) void read();
  },
  /** The student changed what their focus session is about, which can change the subject on their tile. */
  announceSubject() {
    if (state.room) void roomsApi.keepSeat(state.room.id, { announce: true }).catch(() => {});
  },
  dismissNotice() {
    if (state.notice) set({ notice: null });
  },
};

if (process.env.NODE_ENV === "development" && typeof window !== "undefined" && running.sbRoomViewer) {
  roomStore.start(running.sbRoomViewer, null, "auto", true);
}
