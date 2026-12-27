"use client";

import Link from "next/link";
import { DemoDot } from "@/components/rooms/DemoDot";
import { StatusSign, washOf } from "@/components/rooms/StatusSign";
import { Avatar, EmptyState, Skeleton } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { cx } from "@/lib/cx";
import { formatClock, formatMinutes } from "@/lib/format";
import { isDemo } from "@/lib/rooms/demo-id";
import { useDemoPeople } from "@/lib/rooms/demo-mode";
import { useLobby } from "@/lib/rooms/lobby";
import { commonPeople, commonRoom, togetherSeconds, whatTheyDo } from "@/lib/rooms/lively";
import { SEAT_LABEL, SEAT_RING, seatStatuses, type SeatStatus } from "@/lib/rooms/seats";
import { useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import type { RoomFace, RoomListing, RoomMember, StudyRoom } from "@/lib/rooms/types";
import { useServerClock } from "@/lib/study-loop/clock";
import { useSharedFocus } from "@/lib/study-loop/focus-store";
import { useStreak } from "@/lib/study-loop/streak-store";

/** Study rooms on Today: the common room, and the private room you sit in. Other public rooms are only on Rooms (Anudeep). */
export function LiveRoom() {
  const { room, known } = useRoom();
  return (
    <section aria-label="Study room" className="st-card st-room">
      {room ? <MyRoom room={room} /> : known ? <Common /> : <Skeleton lines={4} label="Loading study rooms" />}
    </section>
  );
}

/** Tiles in the common room, taken or free: two rows on a wide screen (Anudeep). */
const SHOWN = 8;
const ROW = 4;

function MyRoom({ room }: { room: StudyRoom }) {
  const viewer = useViewer();
  const { link, online, mine } = useRoom();
  const now = useServerClock();
  const lobby = useLobby();
  /** With the simulated people. */
  const demo = useDemoPeople({ shown: lobby.demo, room, rooms: lobby.rooms, online }, viewer.id, now);
  const { rooms } = demo;
  const shown = demo.room ?? room;
  const clock = now === null ? null : roomClock(room.timer, now);
  const people = [...room.members].sort((a, b) => Number(b.id === viewer.id) - Number(a.id === viewer.id));
  const hall = room.ownerId === null;
  // In the common room, those who are in another room now have a tile too, or share the last one.
  const listing = hall ? rooms?.find((r) => r.id === room.id) : null;
  const here = people.slice(0, listing?.moved?.count ? SHOWN - 1 : SHOWN);
  const moved = commonPeople(listing, SHOWN - here.length, false);
  const taken = here.length + moved.people.length + (moved.more > 0 ? 1 : 0);
  const simulated = shown.members.filter((m) => isDemo(m.id));
  const filling = simulated.slice(0, SHOWN - taken);
  const more = people.length - here.length + simulated.length - filling.length;
  const statuses = seatStatuses({ room: shown, clock, now, link, online: demo.online, mine, viewerId: viewer.id });
  const focusing = [...statuses.values()].filter((s) => s === "focus").length;
  const together = shown.today === undefined || now === null ? 0 : togetherSeconds(shown, focusing, now);
  // In the common room everyone has their own timer. As few words as possible (Anudeep).
  const phase = hall || !clock ? "" : clock.state === "idle" ? "Timer not started" : clock.state === "paused" ? "Paused" : `${clock.phase === "break" ? "Break" : "Focus"} ${formatClock(clock.left)}`;
  if (!hall && room.privacy === "public") {
    return <Common elsewhere={{ note: [`You\u2019re in ${room.name}`, clock?.state !== "idle" && phase].filter(Boolean).join(" \u00b7 "), status: statuses.get(viewer.id) ?? null }} />;
  }
  const tile = (m: RoomMember) => {
    const you = m.id === viewer.id;
    const status = statuses.get(m.id) ?? null;
    return (
      <li key={m.id} className={cx("st-tile", washOf(status), you && "is-you")}>
        <span className="sg-seat st-tile-avatar">
          <Avatar name={m.name} src={m.avatarUrl ?? undefined} presence={status ? SEAT_RING[status] : undefined} />
          <StatusSign status={status} />
        </span>
        <div className="st-tile-bar">
          <div className="st-tile-label">
            <span className="st-tile-name">
              <span className="st-truncate">{you ? `You (${m.name})` : m.name}</span>
              <DemoDot id={m.id} />
            </span>
            <span className="st-truncate st-tile-subject">{[status ? SEAT_LABEL[status] : "Connecting", m.subject].filter(Boolean).join(" \u00b7 ")}</span>
          </div>
        </div>
      </li>
    );
  };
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
              {[`${shown.members.length} here`, phase, together >= 60 && `${formatMinutes(Math.floor(together / 60))} today`].filter(Boolean).join(" \u00b7 ")}
            </p>
          </div>
        </div>
        <Link href="/rooms" className="st-btn st-btn-primary st-btn-h9">
          Open room
        </Link>
      </div>
      <ul className="st-room-grid">
        {here.map(tile)}
        <Faces {...moved} now={now} />
        {filling.map(tile)}
        <EmptySeats of={hall ? SHOWN : ROW} taken={taken + filling.length} />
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

/** Someone who sits in another public room: which one, and what they do there. */
interface Elsewhere {
  note: string;
  status: SeatStatus | null;
}

/** The common room for someone who isn't in it. There is no button to join (Anudeep): the focus timer seats them. */
function CommonPeople({ rooms, seated = false, elsewhere }: { rooms: RoomListing[]; /** Shown under the room they sit in. */ seated?: boolean; elsewhere?: Elsewhere }) {
  const now = useServerClock();
  const focus = useSharedFocus();
  const auto = useStreak()?.streak.autoRoom !== false;
  const room = commonRoom(rooms);
  const name = room?.name ?? "The Common Room";
  const free = !seated && !elsewhere;
  const common = commonPeople(room, seated ? ROW : free ? SHOWN - 1 : SHOWN);
  if (seated && common.count === 0) return null;
  return (
    <section className="st-common" aria-label={`People in ${name}`}>
      <div>
        <h3 className="st-common-name">{name}</h3>
        <p className="st-room-sub">
          {[common.count ? `${common.count} here` : "Nobody here yet", free && (!focus ? "Start focusing to join" : focus.timer.pausedAt ? "You join when your timer runs" : auto && "Taking your seat\u2026")].filter(Boolean).join(" \u00b7 ")}
        </p>
      </div>
      <ul className="st-room-grid">
        <Faces {...common} now={now} mine={elsewhere?.status} />
        {free && <YourSeat />}
        <EmptySeats of={seated ? ROW : SHOWN} taken={common.people.length + (common.more > 0 ? 1 : 0) + (free ? 1 : 0)} />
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

/** Fills up the rows, so a quiet room still looks like a room. */
function EmptySeats({ of, taken }: { of: number; taken: number }) {
  return Array.from({ length: Math.max(0, of - taken) }, (_, i) => <li key={i} className="st-tile is-seat" aria-hidden="true" />);
}

/** People you don't share a room with, at the same tiles. Whoever is in another room shows its name. */
function Faces({ people, more, now, mine }: { people: { face: RoomFace; away: boolean }[]; more: number; now: number | null; /** What the viewer does, known sooner here than in the list. */ mine?: SeatStatus | null }) {
  const viewer = useViewer();
  return (
    <>
      {people.map(({ face: f, away }) => {
        const you = f.id === viewer.id;
        const seen = whatTheyDo(f, now);
        const status = (you && mine) || seen.status;
        const text = seen.text;
        const note = away ? status && SEAT_LABEL[status] : text;
        const room = away && (f.room ?? "In another room");
        return (
          <li key={f.id} className={cx("st-tile", washOf(status), you && "is-you", room && note && "is-tall")}>
            <span className="sg-seat st-tile-avatar">
              <Avatar name={f.name} src={f.avatarUrl ?? undefined} presence={status ? SEAT_RING[status] : undefined} />
              <StatusSign status={status} />
            </span>
            <div className="st-tile-bar">
              <div className="st-tile-label">
                <span className="st-tile-name">
                  <span className="st-truncate">{you ? `You (${f.name})` : f.name}</span>
                  <DemoDot id={f.id} />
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

function Common({ elsewhere }: { elsewhere?: Elsewhere }) {
  const viewer = useViewer();
  const { room, online } = useRoom();
  const now = useServerClock();
  const { rooms: open, demo, failed, refresh } = useLobby();
  const { rooms } = useDemoPeople({ shown: demo, room, rooms: open, online }, viewer.id, now);

  return (
    <>
      <div className="st-room-head">
        <div className="st-min0">
          <h2 className="st-card-title">Study rooms</h2>
          {elsewhere && <p className="st-room-sub">{elsewhere.note}</p>}
        </div>
        {elsewhere ? (
          <Link href="/rooms" className="st-btn st-btn-primary st-btn-h9">
            Open room
          </Link>
        ) : (
          <Link href="/rooms" className="st-link st-meta">
            See all rooms
          </Link>
        )}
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
        <CommonPeople rooms={rooms} elsewhere={elsewhere} />
      )}
    </>
  );
}
