"use client";

import Link from "next/link";
import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Avatar, EmptyState, RoomPreview, Skeleton } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import { useLobby } from "@/lib/rooms/lobby";
import { commonPeople, commonRoom, formatTotal, peopleLine, togetherSeconds, whatTheyDo } from "@/lib/rooms/lively";
import { SEAT_LABEL, SEAT_RING, seatStatuses } from "@/lib/rooms/seats";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import type { RoomFace, RoomListing, StudyRoom } from "@/lib/rooms/types";
import { useServerClock } from "@/lib/study-loop/clock";
import { useSharedFocus } from "@/lib/study-loop/focus-store";
import { useStreak } from "@/lib/study-loop/streak-store";

/** Study rooms on Today: the room you sit in and the common room, or the common room and up to two others to join. */
export function LiveRoom() {
  const { room, known } = useRoom();
  return (
    <section aria-label="Study room" className="st-card st-room">
      {room ? <MyRoom room={room} /> : known ? <OpenRooms /> : <Skeleton lines={4} label="Loading study rooms" />}
    </section>
  );
}

/** Tiles in a room, at most, and in a row on a wide screen. */
const SHOWN = 8;
const ROW = 4;

function MyRoom({ room }: { room: StudyRoom }) {
  const viewer = useViewer();
  const { link, online, mine } = useRoom();
  const now = useServerClock();
  const clock = now === null ? null : roomClock(room.timer, now);
  const people = [...room.members].sort((a, b) => Number(b.id === viewer.id) - Number(a.id === viewer.id));
  const hall = room.ownerId === null;
  const { rooms } = useLobby();
  const here = people.slice(0, SHOWN);
  const more = people.length - here.length;
  // In the common room, those who are in another room now have a tile too.
  const moved = commonPeople(hall ? rooms?.find((r) => r.id === room.id) : null, Math.max(ROW, SHOWN - here.length), false);
  const statuses = seatStatuses({ room, clock, now, link, online, mine, viewerId: viewer.id });
  const focusing = [...statuses.values()].filter((s) => s === "focus").length;
  const together = room.today === undefined || now === null ? 0 : togetherSeconds(room, focusing, now);
  const phase = hall ? (now === null ? "" : `${focusing} focusing`) : !clock ? "" : clock.state === "idle" ? "Timer not started" : clock.state === "paused" ? "Paused" : `${clock.phase === "break" ? "Break" : "Focus"} ${formatClock(clock.left)}`;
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
            {together >= 60 && <p className="st-room-sub">{formatTotal(together)} studied here today</p>}
          </div>
        </div>
        <Link href="/rooms" className="st-btn st-btn-primary st-btn-h9">
          Open room
        </Link>
      </div>
      <ul className="st-room-grid">
        {here.map((m) => {
          const you = m.id === viewer.id;
          const status = statuses.get(m.id) ?? null;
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
        <Faces {...moved} now={now} />
        <EmptySeats taken={here.length + moved.people.length + (moved.more > 0 ? 1 : 0)} />
      </ul>
      {more > 0 && (
        <div className="st-room-foot">
          <span className="st-meta">+{more} more in the room</span>
        </div>
      )}
      {!hall && rooms && <CommonPeople rooms={rooms} seated />}
    </>
  );
}

/** The common room for someone who isn't in it. There is no button to join (Anudeep): the focus timer seats them. */
function CommonPeople({ rooms, seated = false }: { rooms: RoomListing[]; /** They sit in another room. */ seated?: boolean }) {
  const now = useServerClock();
  const focus = useSharedFocus();
  const auto = useStreak()?.streak.autoRoom !== false;
  const room = commonRoom(rooms);
  const name = room?.name ?? "The Common Room";
  const common = commonPeople(room, seated ? ROW : SHOWN - 1);
  if (seated && common.count === 0) return null;
  return (
    <section className="st-common" aria-label={`People in ${name}`}>
      <div>
        <h3 className="st-common-name">{name}</h3>
        <p className="st-room-sub">
          {peopleLine(common.count, common.focusing)}
          {!seated && (focus ? (focus.timer.pausedAt ? ". You join when your timer runs." : auto ? ". Taking your seat\u2026" : "") : ". Start focusing and you join by yourself.")}
        </p>
      </div>
      <ul className="st-room-grid">
        <Faces {...common} now={now} />
        {!seated && <YourSeat />}
        <EmptySeats taken={common.people.length + (common.more > 0 ? 1 : 0) + (seated ? 0 : 1)} />
      </ul>
    </section>
  );
}

function YourSeat() {
  const viewer = useViewer();
  return (
    <li className="st-tile is-free">
      <Avatar name={viewer.name} src={viewer.avatarUrl ?? undefined} />
      <span className="st-tile-free">Your seat</span>
    </li>
  );
}

/** Fills the first row, so a quiet room still looks like a room. */
function EmptySeats({ taken }: { taken: number }) {
  return Array.from({ length: Math.max(0, ROW - taken) }, (_, i) => <li key={i} className="st-tile is-seat" aria-hidden="true" />);
}

/** People you don't share a room with, at the same tiles. Whoever is in another room shows its name. */
function Faces({ people, more, now }: { people: { face: RoomFace; away: boolean }[]; more: number; now: number | null }) {
  const viewer = useViewer();
  return (
    <>
      {people.map(({ face: f, away }) => {
        const { status, text } = whatTheyDo(f, now);
        const you = f.id === viewer.id;
        const note = away ? status && SEAT_LABEL[status] : text;
        const room = away && (f.room ?? "In another room");
        return (
          <li key={f.id} className={cx("st-tile", you && "is-you", room && note && "is-tall")}>
            <Avatar name={f.name} src={f.avatarUrl ?? undefined} presence={status ? SEAT_RING[status] : undefined} className="st-tile-avatar" />
            <div className="st-tile-bar">
              <div className="st-tile-label">
                <span className="st-tile-name">
                  <span className="st-truncate">{you ? `You (${f.name})` : f.name}</span>
                </span>
                {note && <span className="st-truncate st-tile-subject">{note}</span>}
                {room && (
                  <span className="st-truncate st-tile-subject" title={room}>
                    {room}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
      {more > 0 && (
        <li className="st-tile is-more">
          <span className="st-tile-free">+{more} more</span>
        </li>
      )}
    </>
  );
}

/** Joins a room and says what went wrong, if anything. */
function useJoin(refresh: () => Promise<void>): [boolean, (id: string) => void] {
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);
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
  return [busy, (id) => void join(id)];
}

function OpenRooms() {
  const { rooms, failed, refresh } = useLobby();
  const now = useServerClock();
  const [, join] = useJoin(refresh);
  // Rooms with someone in them, then those they know, as long as a seat is free. The common room is always there, and has no way to join.
  const open = (rooms ?? []).filter((r) => !r.hall && r.count < r.capacity && (r.count > 0 || r.known)).slice(0, 2);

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
      ) : (
        <CommonPeople rooms={rooms} />
      )}
      {open.length > 0 && (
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
                onJoin={() => join(r.id)}
              />
            );
          })}
        </ul>
      )}
    </>
  );
}
