"use client";

import Link from "next/link";
import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Avatar, EmptyState, RoomPreview, Skeleton } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import { useLobby } from "@/lib/rooms/lobby";
import { SEAT_LABEL, SEAT_RING, seatStatus } from "@/lib/rooms/seats";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import type { StudyRoom } from "@/lib/rooms/types";
import { useServerClock } from "@/lib/study-loop/clock";

/** Study rooms on Today: the room you sit in, or up to three to join. */
export function LiveRoom() {
  const { room } = useRoom();
  return (
    <section aria-label="Study room" className="st-card st-room">
      {room ? <MyRoom room={room} /> : <OpenRooms />}
    </section>
  );
}

const SHOWN = 8;

function MyRoom({ room }: { room: StudyRoom }) {
  const viewer = useViewer();
  const { link, online, mine } = useRoom();
  const now = useServerClock();
  const clock = now === null ? null : roomClock(room.timer, now);
  const people = [...room.members].sort((a, b) => Number(b.id === viewer.id) - Number(a.id === viewer.id));
  const more = people.length - SHOWN;
  const phase = !clock ? "" : clock.state === "idle" ? "Timer not started" : clock.state === "paused" ? "Paused" : `${clock.phase === "break" ? "Break" : "Focus"} ${formatClock(clock.left)}`;
  return (
    <>
      <div className="st-room-head">
        <div className="st-room-title">
          {link === "live" && (
            <span className="st-live-badge">
              <span className="st-live-dot st-live-pulse" aria-hidden="true" />
              Live
            </span>
          )}
          <div className="st-min0">
            <h2 className="st-card-title st-truncate">{room.name}</h2>
            <p className="st-room-sub">
              {room.members.length} in the room {"\u00b7"} {phase}
            </p>
          </div>
        </div>
        <Link href="/rooms" className="st-btn st-btn-primary st-btn-h9">
          Open room
        </Link>
      </div>
      <ul className="st-room-grid">
        {people.slice(0, SHOWN).map((m) => {
          const you = m.id === viewer.id;
          const status = !clock || (!you && link !== "live") ? null : seatStatus(you ? mine : online.get(m.id), clock);
          return (
            <li key={m.id} className={cx("st-tile", you && "is-you")}>
              <Avatar name={m.name} src={m.avatarUrl ?? undefined} presence={status ? SEAT_RING[status] : undefined} className="st-tile-avatar" />
              <div className="st-tile-bar">
                <div className="st-tile-label">
                  <span className="st-tile-name">
                    <span className="st-truncate">{you ? `You (${m.name})` : m.name}</span>
                  </span>
                  <span className="st-truncate st-tile-subject">{m.subject ?? (status ? SEAT_LABEL[status] : "Connecting")}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <div className="st-room-foot">
          <span className="st-meta">+{more} more in the room</span>
        </div>
      )}
    </>
  );
}

function OpenRooms() {
  const toaster = useToaster();
  const { rooms, failed, refresh } = useLobby();
  const now = useServerClock();
  const [busy, setBusy] = useState(false);
  // Rooms with someone in them and a free seat, then the student's own.
  const open = (rooms ?? []).filter((r) => r.count < r.capacity && (r.count > 0 || r.known)).slice(0, 3);

  async function join(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await roomStore.join({ id });
    } catch (e) {
      toaster.show({ tone: "danger", title: (e as Error).message });
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="st-room-head">
        <h2 className="st-card-title">Study rooms</h2>
        <Link href="/rooms" className="st-link st-meta">
          See all rooms
        </Link>
      </div>
      {rooms === null && failed ? (
        <EmptyState
          icon="alert"
          title={"Rooms didn\u2019t load"}
          body="Check your connection and try again."
          action={
            <button type="button" className="st-btn st-btn-tint st-btn-h9" onClick={() => void refresh()}>
              Try again
            </button>
          }
        />
      ) : rooms === null ? (
        <Skeleton lines={4} label="Loading study rooms" />
      ) : open.length === 0 ? (
        <EmptyState
          icon="users"
          title="Study next to someone"
          body="No one is in a room right now. Open one and invite a friend."
          action={
            <Link href="/rooms" className="st-btn st-btn-tint st-btn-h9">
              Go to rooms
            </Link>
          }
        />
      ) : (
        <ul className="sb-list st-room-list">
          {open.map((r) => {
            const clock = now === null || r.count === 0 ? null : roomClock(r.timer, now);
            return (
              <RoomPreview
                key={r.id}
                name={r.name}
                privacy={r.privacy}
                phase={clock?.phase}
                phaseLeft={clock?.state === "running" ? `${formatClock(clock.left)} left` : undefined}
                people={r.faces.map((f) => ({ name: f.name, src: f.avatarUrl ?? undefined }))}
                count={r.count}
                onJoin={() => void join(r.id)}
              />
            );
          })}
        </ul>
      )}
    </>
  );
}
