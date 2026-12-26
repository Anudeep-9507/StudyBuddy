"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { showToast, type ToastInput } from "@/components/study-loop/Toaster";
import { Toast } from "@/components/ui";
import { useViewer } from "./ViewerProvider";
import { roomsApi } from "@/lib/rooms/api";
import { peopleNames, roundCompany, sprintResult, whatToSay } from "@/lib/rooms/lively";
import { seatStatuses } from "@/lib/rooms/seats";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import { useServerClock } from "@/lib/study-loop/clock";
import { oncePerBrowser } from "@/lib/study-loop/once";
import { playTimerSound, type TimerSound } from "@/lib/study-loop/timer-sounds";

const TOAST_MS = 5000;

/**
 * Says what happens in the room on every screen, for as long as the student has a seat: the shared timer, with its
 * sounds, and what others send them. While they focus, only the timer and their own sprint speak.
 */
export function RoomCues() {
  return useRoom().room ? <Cues /> : null;
}

function Cues() {
  const { room, mine, online } = useRoom();
  const viewer = useViewer();
  const now = useServerClock();
  const clock = room && now !== null ? roomClock(room.timer, now) : null;
  const key = clock?.key ?? null;
  const state = clock?.state ?? null;
  const roomId = room?.id ?? null;
  const last = useRef<{ roomId: string | null; key: string | null; state: string | null }>({ roomId, key, state });
  /** Only on a screen without a Toaster of its own. */
  const [toast, setToast] = useState<ToastInput | null>(null);
  useNews((said) => showToast(said) || setToast(said));

  const moved = useEffectEvent((before: typeof last.current) => {
    if (!room || !clock || before.roomId !== room.id || before.key === null) return;
    const play = (sound: TimerSound) => oncePerBrowser("sb-room-cue", `${room.id} ${room.timer.version} ${clock.key} ${clock.state}`, () => playTimerSound(sound));

    if (before.key !== clock.key) {
      // A break the student took on their own ends when the room moves on, so nobody stays "on break" by accident.
      if (mine === "break") roomStore.say("auto");
      if (clock.state === "idle") return;
      const rest = clock.phase === "break";
      play(rest ? "break" : "start");
      const where = window.location.pathname === "/rooms" ? "" : ` in ${room.name}`;
      // Skipping to the break is no round done.
      const whole = rest && now !== null && now - Date.parse(room.timer.startedAt ?? "") > 5000;
      const company = whole ? roundCompany(room, viewer.id, (id) => online.get(id) === "auto", now) : [];
      const title = company.length
        ? `Round ${clock.round} done${where}, together with ${peopleNames(company)}. Break time.`
        : rest
          ? `Break time${where}. Rest your eyes for a bit.`
          : `Focus time${where}. Everyone is on it together.`;
      const said: ToastInput = { tone: "info", title };
      if (!showToast(said)) setToast(said);
      return;
    }
    if (before.state === "running" && clock.state === "paused") play("stop");
    if (before.state === "paused" && clock.state === "running") play("resume");
  });
  useEffect(() => {
    const before = last.current;
    last.current = { roomId, key, state };
    moved(before);
  }, [roomId, key, state]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  return (
    toast && (
      <div className="sl-toasts" aria-live="polite">
        <Toast {...toast} onClose={() => setToast(null)} className="sl-toast-enter" />
      </div>
    )
  );
}

const HEARD = "sb-room-heard";
/** Everyone in a sprint asks for its result after this; the first one is enough. */
const RESULT_MS = 2000;

/** The last event the student was told about, in any tab. */
function heard(user: string): number | null {
  try {
    const id = window.localStorage.getItem(`${HEARD}:${user}`);
    return id === null ? null : Number(id);
  } catch {
    return null;
  }
}

/** Cheers, nudges, requests and sprints, told once, in a tab they look at. */
function useNews(say: (toast: ToastInput) => void) {
  const { id: user } = useViewer();
  const { room, link, online, mine } = useRoom();
  const now = useServerClock();
  const newest = room?.events?.at(-1)?.id ?? null;
  const clock = room && now !== null ? roomClock(room.timer, now) : null;
  const focusing = seatStatuses({ room, clock, now, link, online, mine, viewerId: user }).get(user) === "focus";
  const ask = room?.pairAsks?.[0]?.id ?? null;
  const inRoom = room?.events !== undefined;
  /** For a browser that keeps nothing. */
  const memory = useRef<number | null>(null);

  const hear = useEffectEvent(() => {
    if (!room || now === null) return;
    const after = heard(user) ?? memory.current;
    const upTo = newest ?? 0;
    // What happened before this browser first looked is no news. During a focus, what comes in waits.
    if (after !== null && (focusing || after >= upTo)) return;
    memory.current = upTo;
    try {
      window.localStorage.setItem(`${HEARD}:${user}`, String(upTo));
    } catch {
      // This tab remembers.
    }
    const [title, body] = after === null ? [] : whatToSay(room, user, after, now, window.location.pathname === "/rooms");
    if (title) say({ tone: "info", title, body });
  });
  const visible = now !== null && document.visibilityState === "visible";
  useEffect(() => {
    if (visible && inRoom) hear();
  }, [visible, inRoom, focusing, newest]);

  const asked = useEffectEvent((id: string) => {
    const from = room?.members.find((m) => m.id === room.pairAsks?.find((a) => a.id === id)?.from);
    if (!from || window.location.pathname === "/rooms") return;
    oncePerBrowser("sb-room-ask", id, () =>
      say({
        tone: "info",
        title: `${from.name} would like to study side by side.`,
        action: (
          <Link href="/rooms" className="sb-btn sb-btn-soft sb-btn-sm">
            Answer
          </Link>
        ),
      }),
    );
  });
  useEffect(() => {
    if (ask && visible && !focusing) asked(ask);
  }, [ask, visible, focusing]);

  const sprint = room?.sprint;
  const joined = sprint?.people.some((p) => p.id === user) ?? false;
  const over = joined && !!sprint && now !== null && now > Date.parse(sprint.endsAt) + RESULT_MS;
  const sprintId = sprint?.id ?? null;
  const finished = sprint?.finished ?? false;
  useEffect(() => {
    if (!over || !sprintId || finished) return;
    const get = () => void roomStore.act(() => roomsApi.finishSprint(sprintId)).catch(() => {});
    get();
    const id = window.setInterval(get, 20_000);
    return () => window.clearInterval(id);
  }, [over, sprintId, finished]);
  const result = useEffectEvent(() => {
    if (!sprint) return;
    const { made, text } = sprintResult(sprint, user);
    oncePerBrowser("sb-room-sprint", sprint.id, () => say({ tone: made ? "success" : "info", title: text }));
  });
  useEffect(() => {
    if (over && finished) result();
  }, [over, finished]);
}
