"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { readBadge } from "@/lib/rooms/badges";
import { CHEERS, commonPeople, focusProgress, isCheer, minutesIn, seatOrder, sinceRead, whatTheyDo } from "@/lib/rooms/lively";
import { SEAT_LABEL, SEAT_RING, type SeatStatus } from "@/lib/rooms/seats";
import type { Cheer, RoomFace, RoomListing, RoomMember, StudyRoom } from "@/lib/rooms/types";

/** A desk is new for this long after someone sat down at it. */
const NEW_MS = 6000;
const BURST_MS = 3200;
/** Tiles on a wide screen, so a quiet room still looks like a room: two rows of three. */
const TILES = 6;
/** The most tiles for people who aren't in the room you sit in. */
const FACES = 8;

/** Everyone in the room at their desks. */
export function RoomStage({
  room,
  listing,
  now,
  statuses,
  viewerId,
  onInvite,
  onPerson,
}: {
  room: StudyRoom;
  /** The same room in the lobby, which knows who of the common room is in another one. */
  listing?: RoomListing;
  now: number | null;
  statuses: ReadonlyMap<string, SeatStatus | null>;
  viewerId: string;
  /** Missing when only the host invites. */
  onInvite?: () => void;
  onPerson: (id: string) => void;
}) {
  const bursts = useBursts(room);
  const people = seatOrder(room, viewerId);
  const names = new Map(people.map((m) => [m.id, m.id === viewerId ? "you" : m.name]));
  const hall = room.ownerId === null;
  const free = room.capacity - people.length;
  const moved = commonPeople(hall ? listing : null, FACES, false);
  const seats = free > 0 && !(room.rules?.locked && room.ownerId !== viewerId);

  return (
    <ul className="rm-grid">
      {people.map((m) => (
        <Desk
          key={m.id}
          room={room}
          member={m}
          you={m.id === viewerId}
          status={statuses.get(m.id) ?? null}
          now={now}
          pairName={m.pairWith ? names.get(m.pairWith) : undefined}
          burst={bursts.find((b) => b.at === m.id)}
          onOpen={() => onPerson(m.id)}
        />
      ))}
      <Faces {...moved} now={now} viewerId={viewerId} onPerson={onPerson} />
      {seats && onInvite && (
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
      {seats && <EmptySeats count={Math.min(onInvite ? free - 1 : free, TILES - people.length - moved.people.length - (moved.more > 0 ? 1 : 0) - (onInvite ? 1 : 0))} />}
    </ul>
  );
}

/** The common room for someone who isn't in it: with a seat for them, or, from another room, only its people. There is no button to join (Anudeep): the focus timer seats them. */
export function CommonStage({
  room,
  now,
  viewerId,
  seat,
  onPerson,
}: {
  room: RoomListing | null;
  now: number | null;
  viewerId: string;
  /** What the seat kept for them says. Null when they sit in another room. */
  seat: { name: string; note: string } | null;
  onPerson: (id: string) => void;
}) {
  const common = commonPeople(room, FACES);
  return (
    <ul className="rm-grid">
      <Faces {...common} now={now} viewerId={viewerId} onPerson={onPerson} />
      {seat && (
        <li className="rm-tile is-free">
          <Link href="/today">
            <span className="rm-free-icon">
              <Icon name="play" size={20} />
            </span>
            <span className="rm-tile-name">{seat.name}</span>
            <span className="rm-tile-caption">{seat.note}</span>
          </Link>
        </li>
      )}
      {seat && <EmptySeats count={TILES - 1 - common.people.length - (common.more > 0 ? 1 : 0)} />}
    </ul>
  );
}

/** Until it is clear whether they have a seat. */
export function StageLoading() {
  return (
    <ul className="rm-grid" aria-hidden="true">
      {Array.from({ length: TILES }, (_, i) => (
        <li key={i} className="rm-tile is-loading" />
      ))}
    </ul>
  );
}

function EmptySeats({ count }: { count: number }) {
  return Array.from({ length: Math.max(0, count) }, (_, i) => <li key={i} className="rm-tile is-seat" aria-hidden="true" />);
}

/** People you don't share a room with, at the same tiles. Whoever is in another room shows its name. */
function Faces({ people, more, now, viewerId, onPerson }: { people: { face: RoomFace; away: boolean }[]; more: number; now: number | null; viewerId: string; onPerson: (id: string) => void }) {
  return (
    <>
      {people.map(({ face: f, away }) => {
        const { status, text } = whatTheyDo(f, now);
        const you = f.id === viewerId;
        const line = `${you ? `You (${f.name})` : f.name}${away ? ` \u00b7 ${f.room ?? "In another room"}` : ""}`;
        return (
          <li key={f.id} className={cx("rm-tile", you && "is-you", status && `is-${status}`)}>
            <button type="button" className="rm-desk" onClick={() => onPerson(f.id)} aria-label={`${line}${text ? `, ${text}` : ""}. More about ${you ? "you" : f.name}`}>
              <span className="rm-tile-body">
                <span className="rm-seat">
                  <Avatar name={f.name} src={f.avatarUrl ?? undefined} size="lg" presence={status ? SEAT_RING[status] : undefined} />
                </span>
                {text && <span className="rm-tile-caption">{text}</span>}
              </span>
              <span className="rm-tile-bar">
                <span className={cx("rm-dot", `is-${status ?? "here"}`)} aria-hidden="true" />
                <span className="rm-truncate" title={line}>
                  {line}
                </span>
              </span>
            </button>
          </li>
        );
      })}
      {more > 0 && (
        <li className="rm-tile is-more">
          <span className="rm-more">+{more}</span>
          <span className="rm-tile-caption">more</span>
        </li>
      )}
    </>
  );
}

function Desk({
  room,
  member: m,
  you,
  status,
  now,
  pairName,
  burst,
  onOpen,
}: {
  room: StudyRoom;
  member: RoomMember;
  you: boolean;
  status: SeatStatus | null;
  now: number | null;
  pairName?: string;
  burst?: Burst;
  onOpen: () => void;
}) {
  const progress = now === null || status !== "focus" ? null : focusProgress(m, now);
  const minutes = now === null ? null : minutesIn(m, status, now);
  const today = m.todaySeconds == null ? null : m.todaySeconds + (status === "focus" && now !== null ? sinceRead(room, now) : 0);
  const badge = m.badges?.length ? readBadge(m.badges[0]) : null;
  const fresh = now !== null && now - Date.parse(m.joinedAt) < NEW_MS;
  const caption = !status ? "Connecting" : `${SEAT_LABEL[status]}${minutes === null ? "" : ` \u00b7 ${minutes < 1 ? "just now" : formatMinutes(minutes)}`}`;
  const name = you ? `You (${m.name})` : m.name;
  return (
    <li className={cx("rm-tile", you && "is-you", status && `is-${status}`, fresh && "is-new")}>
      <button type="button" className="rm-desk" onClick={onOpen} aria-label={`${name}, ${caption}. More about ${you ? "you" : m.name}`}>
        <span className="rm-tile-body">
          <span className="rm-seat">
            {progress !== null && <Ring progress={progress} />}
            <Avatar name={m.name} src={m.avatarUrl ?? undefined} size="lg" presence={status && progress === null ? SEAT_RING[status] : undefined} />
          </span>
          <span className="rm-tile-caption">{caption}</span>
          {m.note && (
            <span className="rm-tile-note" title={m.note}>
              {m.note}
            </span>
          )}
          {(today !== null || !!m.streak?.days || badge) && (
            <span className="rm-facts">
              {today !== null && today >= 60 && <span>{formatMinutes(Math.floor(today / 60))} today</span>}
              {!!m.streak?.days && (
                <span className={cx("rm-fact-streak", !m.streak.done && "is-open")} title={`${m.streak.days}-day streak${m.streak.done ? "" : ", today not done yet"}`}>
                  <Icon name="flame" size={14} /> {m.streak.days}
                </span>
              )}
              {badge && (
                <span title={badge.name}>
                  <Icon name={badge.icon === "flame" ? "trophy" : badge.icon} size={14} />
                  <span className="rm-sr">{badge.name}</span>
                </span>
              )}
            </span>
          )}
        </span>
        <span className="rm-tile-bar">
          <span className={cx("rm-dot", `is-${status ?? "offline"}`)} aria-hidden="true" />
          <span className="rm-truncate">
            {name}
            {m.subject ? ` \u00b7 ${m.subject}` : ""}
          </span>
          {pairName ? <span className="rm-host">With {pairName}</span> : m.id === room.ownerId && <span className="rm-host">Host</span>}
        </span>
      </button>
      {burst && (
        <span key={burst.id} className="rm-burst" aria-hidden="true">
          <Icon name={CHEERS[burst.kind].icon} size={14} /> {burst.text}
        </span>
      )}
    </li>
  );
}

const R = 38;
const ROUND = 2 * Math.PI * R;

/** How far they are through the focus on their own timer. */
function Ring({ progress }: { progress: number }) {
  return (
    <svg className="rm-ring" viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r={R} />
      <circle cx="42" cy="42" r={R} strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - progress / 100)} transform="rotate(-90 42 42)" />
    </svg>
  );
}

interface Burst {
  id: number;
  /** Whose desk it shows at: who got the cheer, or who sent one to everyone. */
  at: string;
  kind: Cheer;
  text: string;
}

/** Cheers that arrive while the room is on screen, each for a moment. */
function useBursts(room: StudyRoom): Burst[] {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const last = useRef<{ room: string; id: number } | null>(null);
  const { id: roomId, events } = room;
  useEffect(() => {
    if (!events) return;
    const newest = events.at(-1)?.id ?? 0;
    const before = last.current;
    last.current = { room: roomId, id: Math.max(newest, before?.room === roomId ? before.id : 0) };
    if (!before || before.room !== roomId) return;
    const got = events.flatMap((e) =>
      e.id > before.id && isCheer(e.kind) ? [{ id: e.id, at: e.target?.id ?? e.actor.id, kind: e.kind, text: e.target ? `${CHEERS[e.kind].label}, ${e.actor.name}` : CHEERS[e.kind].label }] : [],
    );
    if (!got.length) return;
    const ids = new Set(got.map((b) => b.id));
    got.reverse();
    window.setTimeout(() => setBursts((b) => [...got, ...b]), 0);
    window.setTimeout(() => setBursts((b) => b.filter((x) => !ids.has(x.id))), BURST_MS);
  }, [roomId, events]);
  return bursts;
}
