"use client";

import { LogOut } from "lucide-react";
import { Avatar, Icon, type IconName } from "@/components/ui";
import { cx } from "@/lib/cx";
import { SEAT_LABEL, SEAT_RING, seatStatus, type SeatChoice, type SeatStatus } from "@/lib/rooms/seats";
import { roomStore, type RoomLink } from "@/lib/rooms/store";
import type { RoomClock } from "@/lib/rooms/timer";
import type { RoomMember, StudyRoom } from "@/lib/rooms/types";
import { useRain } from "@/lib/study-loop/rain";

const CHOICES: { value: SeatChoice; label: string; icon: IconName }[] = [
  { value: "auto", label: "Studying", icon: "book" },
  { value: "break", label: "On break", icon: "coffee" },
  { value: "away", label: "Away", icon: "clock" },
];

/** Seats drawn on a wide screen, so a quiet room still looks like a room: two rows of three. */
const SEATS_SHOWN = 6;

/** Everyone in the room, one tile each, and the bar under them: your status, rain, inviting and leaving. */
export function RoomStage({
  room,
  clock,
  link,
  online,
  mine,
  viewerId,
  busy,
  onInvite,
  onLeave,
}: {
  room: StudyRoom;
  clock: RoomClock | null;
  link: RoomLink;
  online: ReadonlyMap<string, SeatChoice>;
  mine: SeatChoice;
  viewerId: string;
  busy: boolean;
  onInvite: () => void;
  onLeave: () => void;
}) {
  const [rainOn, toggleRain] = useRain();
  const people = [...room.members].sort((a, b) => Number(b.id === viewerId) - Number(a.id === viewerId));
  const free = room.capacity - people.length;
  // Until the room has answered, nobody is called offline.
  const statusOf = (m: RoomMember): SeatStatus | null =>
    !clock || (link !== "live" && m.id !== viewerId) || (link === "live" && online.size === 0)
      ? null
      : seatStatus(m.id === viewerId ? mine : online.get(m.id), clock);

  return (
    <>
      <ul className="rm-grid">
        {people.map((m) => (
          <Tile key={m.id} member={m} you={m.id === viewerId} host={m.id === room.ownerId} status={statusOf(m)} />
        ))}
        {free > 0 && (
          <li className="rm-tile is-free">
            <button type="button" onClick={onInvite}>
              <span className="rm-free-icon">
                <Icon name="plus" size={20} />
              </span>
              <span className="rm-tile-name">Invite someone</span>
              <span className="rm-tile-caption">{free === 1 ? "1 seat free" : `${free} seats free`}</span>
            </button>
          </li>
        )}
        {Array.from({ length: Math.max(0, Math.min(free - 1, SEATS_SHOWN - people.length - 1)) }, (_, i) => (
          <li key={`seat-${i}`} className="rm-tile is-seat" aria-hidden="true" />
        ))}
      </ul>

      <div className="rm-dock">
        <div className="rm-dock-group" role="group" aria-label="Your status">
          {CHOICES.map((c) => (
            <button key={c.value} type="button" className={cx("rm-dbtn", mine === c.value && "is-on")} aria-pressed={mine === c.value} onClick={() => roomStore.say(c.value)}>
              <Icon name={c.icon} size={16} />
              <span>{c.label}</span>
            </button>
          ))}
        </div>
        <div className="rm-dock-group">
          <button type="button" className={cx("rm-dbtn", rainOn && "is-on")} aria-pressed={rainOn} onClick={toggleRain}>
            <Icon name="cloud-rain" size={16} />
            <span>{rainOn ? "Rain on" : "Rain sound"}</span>
          </button>
          <button type="button" className="rm-dbtn is-leave" disabled={busy} onClick={onLeave}>
            <LogOut size={16} strokeWidth={2} aria-hidden="true" focusable="false" className="sb-icon" />
            <span>Leave room</span>
          </button>
        </div>
      </div>
    </>
  );
}

function Tile({ member, you, host, status }: { member: RoomMember; you: boolean; host: boolean; status: SeatStatus | null }) {
  return (
    <li className={cx("rm-tile", you && "is-you", status === "offline" && "is-offline")}>
      <div className="rm-tile-body">
        <Avatar name={member.name} src={member.avatarUrl ?? undefined} size="lg" presence={status ? SEAT_RING[status] : undefined} />
        <span className="rm-tile-caption">{status ? SEAT_LABEL[status] : "Connecting"}</span>
        {member.note && (
          <p className="rm-tile-note" title={member.note}>
            {member.note}
          </p>
        )}
      </div>
      <div className="rm-tile-bar">
        <span className={cx("rm-dot", `is-${status ?? "offline"}`)} aria-hidden="true" />
        <span className="rm-truncate">
          {you ? `You (${member.name})` : member.name}
          {member.subject ? ` \u00b7 ${member.subject}` : ""}
        </span>
        {host && <span className="rm-host">Host</span>}
      </div>
    </li>
  );
}
