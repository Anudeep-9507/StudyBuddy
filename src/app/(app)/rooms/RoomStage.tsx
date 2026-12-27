"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { DemoDot } from "@/components/rooms/DemoDot";
import { StatusSign, washOf } from "@/components/rooms/StatusSign";
import { Avatar, Icon, type IconName } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { readBadge } from "@/lib/rooms/badges";
import { isDemo } from "@/lib/rooms/demo-id";
import { atDesk, CHEERS, cheersFor, commonPeople, focusProgress, minutesIn, seatOrder, sinceRead, whatTheyDo } from "@/lib/rooms/lively";
import { pauseOffScreen } from "@/lib/rooms/on-screen";
import { SEAT_LABEL, SEAT_RING, type SeatStatus } from "@/lib/rooms/seats";
import type { Cheer, RoomFace, RoomListing, RoomMember, StudyRoom } from "@/lib/rooms/types";

/** A desk is new for this long after someone sat down at it. */
const NEW_MS = 6000;
const BURST_MS = 3200;
/** Tiles on a wide screen, so a quiet room still looks like a room: two rows of three. */
const TILES = 6;
/** The most tiles for people who aren't in the room you sit in. */
const FACES = 8;
const KINDS = Object.keys(CHEERS) as Cheer[];

/** Everyone in the room at their desks. */
export function RoomStage({
  room,
  listing,
  now,
  statuses,
  viewerId,
  busy,
  onInvite,
  onCheer,
  onPerson,
}: {
  room: StudyRoom;
  /** The same room in the lobby, which knows who of the common room is in another one. */
  listing?: RoomListing;
  now: number | null;
  statuses: ReadonlyMap<string, SeatStatus | null>;
  viewerId: string;
  busy: boolean;
  /** Missing when only the host invites. */
  onInvite?: () => void;
  onCheer: (kind: Cheer, to: string) => void;
  onPerson: (id: string) => void;
}) {
  const bursts = useBursts(room);
  const people = seatOrder(room, viewerId);
  const cheers = cheersFor(room.events);
  const names = new Map(people.map((m) => [m.id, m.id === viewerId ? "you" : m.name]));
  const hall = room.ownerId === null;
  const free = room.capacity - people.length;
  const moved = commonPeople(hall ? listing : null, FACES, false);
  const seats = free > 0 && !(room.rules?.locked && room.ownerId !== viewerId);

  const { cheer, open } = useSteady(onCheer, onPerson);

  const desk = (m: RoomMember) => (
    <Desk
      key={m.id}
      room={room}
      member={m}
      you={m.id === viewerId}
      status={statuses.get(m.id) ?? null}
      now={now}
      pairName={m.pairWith ? names.get(m.pairWith) : undefined}
      burst={bursts.find((b) => b.at === m.id)}
      cheers={cheers.get(m.id)}
      busy={busy}
      onCheer={cheer}
      onOpen={open}
    />
  );

  return (
    <>
      <ul className="rm-grid">
        {people.filter((m) => !isDemo(m.id)).map(desk)}
        <Faces {...moved} now={now} viewerId={viewerId} onPerson={onPerson} />
        {people.filter((m) => isDemo(m.id)).map(desk)}
        {seats && onInvite && (
          <li className="rm-tile is-free">
            <button type="button" onClick={onInvite}>
              <span className="rm-free-icon">
                <Icon name="plus" size={20} />
              </span>
              <span className="rm-tile-name">Invite friends</span>
              <span className="rm-tile-caption">{free === 1 ? "1 seat free" : `${free} seats free`}</span>
            </button>
          </li>
        )}
        {seats && <EmptySeats count={Math.min(onInvite ? free - 1 : free, TILES - people.length - moved.people.length - (moved.more > 0 ? 1 : 0) - (onInvite ? 1 : 0))} />}
      </ul>
    </>
  );
}

/** The common room for someone who isn't in it: with a seat for them, or, from another room, only its people. There is no button to join (Anudeep): the focus timer seats them. */
export function CommonStage({
  room,
  now,
  viewerId,
  seat,
  everyone = false,
  onPerson,
}: {
  room: RoomListing | null;
  now: number | null;
  viewerId: string;
  /** What the seat kept for them says. Null when they sit in another room. */
  seat: { name: string; note: string } | null;
  /** All of them, instead of the first few. */
  everyone?: boolean;
  onPerson: (id: string) => void;
}) {
  const common = commonPeople(room, everyone ? Infinity : FACES);
  return (
    <>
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
    </>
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
  const { open } = useSteady(undefined, onPerson);
  return (
    <>
      {people.map(({ face: f, away }) => (
        <FaceTile key={f.id} id={f.id} name={f.name} avatarUrl={f.avatarUrl} elsewhere={away ? (f.room ?? "In another room") : null} {...whatTheyDo(f, now)} you={f.id === viewerId} onOpen={open} />
      ))}
      {more > 0 && (
        <li className="rm-tile is-more">
          <span className="rm-more">+{more}</span>
          <span className="rm-tile-caption">more</span>
        </li>
      )}
    </>
  );
}

/** One of them. The page redraws every second; this only when something on the tile changed. */
const FaceTile = memo(function FaceTile({
  id,
  name,
  avatarUrl,
  elsewhere,
  status,
  text,
  you,
  onOpen,
}: {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** The room they are in, when it is another one. */
  elsewhere: string | null;
  you: boolean;
  onOpen: (id: string) => void;
} & ReturnType<typeof whatTheyDo>) {
  const line = `${you ? `You (${name})` : name}${elsewhere ? ` \u00b7 ${elsewhere}` : ""}`;
  return (
    <li ref={pauseOffScreen} className={cx("rm-tile", you && "is-you", status && `is-${status}`)}>
      <button type="button" className="rm-desk" onClick={() => onOpen(id)} aria-label={`${line}${text ? `, ${text}` : ""}. More about ${you ? "you" : name}`}>
        <span className={cx("rm-tile-body", washOf(status))}>
          <span className="rm-seat">
            <Avatar name={name} src={avatarUrl ?? undefined} size="lg" presence={status ? SEAT_RING[status] : undefined} />
            <StatusSign status={status} />
          </span>
          {text && <span className="rm-tile-caption">{text}</span>}
        </span>
        <span className="rm-tile-bar">
          <span className={cx("rm-dot", `is-${status ?? "here"}`)} aria-hidden="true" />
          <span className="rm-truncate" title={line}>
            {line}
            <DemoDot id={id} />
          </span>
        </span>
      </button>
    </li>
  );
});

/** The same two functions for as long as the tiles are there, so a redraw of the page doesn't redraw every tile. They call the latest ones. */
function useSteady(onCheer: ((kind: Cheer, to: string) => void) | undefined, onPerson: (id: string) => void) {
  const latest = useRef({ onCheer, onPerson });
  useEffect(() => {
    latest.current = { onCheer, onPerson };
  });
  const cheer = useCallback((kind: Cheer, to: string) => latest.current.onCheer?.(kind, to), []);
  const open = useCallback((id: string) => latest.current.onPerson(id), []);
  return { cheer, open };
}

/** Works out what a tile says at this moment. */
function Desk({
  room,
  member: m,
  you,
  status,
  now,
  pairName,
  burst,
  cheers,
  busy,
  onCheer,
  onOpen,
}: {
  room: StudyRoom;
  member: RoomMember;
  you: boolean;
  status: SeatStatus | null;
  now: number | null;
  pairName?: string;
  burst?: Burst;
  /** What they got lately. */
  cheers?: Partial<Record<Cheer, number>>;
  busy: boolean;
  onCheer: (kind: Cheer, to: string) => void;
  onOpen: (id: string) => void;
}) {
  const progress = now === null || status !== "focus" ? null : focusProgress(m, now);
  const minutes = now === null ? null : minutesIn(m, status, now);
  const today = m.todaySeconds == null ? null : m.todaySeconds + (status === "focus" && now !== null ? sinceRead(room, now) : 0);
  return (
    <DeskTile
      id={m.id}
      name={m.name}
      avatarUrl={m.avatarUrl}
      subject={m.subject}
      note={m.note}
      you={you}
      status={status}
      fresh={now !== null && now - Date.parse(m.joinedAt) < NEW_MS}
      caption={!status ? "Connecting" : `${SEAT_LABEL[status]}${minutes === null ? "" : ` \u00b7 ${minutes < 1 ? "just now" : formatMinutes(minutes)}`}`}
      // In steps of half a percent, a third of a pixel on the ring.
      progress={progress === null ? null : Math.round(progress * 2) / 2}
      today={today === null ? null : today < 60 ? "" : `${formatMinutes(Math.floor(today / 60))} today`}
      streak={m.streak?.days ?? 0}
      streakDone={!!m.streak?.done}
      badgeId={m.badges?.[0]}
      host={m.id === room.ownerId}
      pairName={pairName}
      burst={burst}
      canCheer={!!m.canCheer}
      cheers={cheers && KINDS.map((k) => cheers[k] ?? 0).join()}
      busy={busy}
      onCheer={onCheer}
      onOpen={onOpen}
    />
  );
}

/** A desk. The page redraws every second; this only when something on the tile changed, so everything here is a plain value. */
const DeskTile = memo(function DeskTile({
  id,
  name: who,
  avatarUrl,
  subject,
  note,
  you,
  status,
  fresh,
  caption,
  progress,
  today,
  streak,
  streakDone,
  badgeId,
  host,
  pairName,
  burst,
  canCheer,
  cheers,
  busy,
  onCheer,
  onOpen,
}: {
  id: string;
  name: string;
  avatarUrl: string | null;
  subject: string | null;
  note: string | null;
  you: boolean;
  status: SeatStatus | null;
  /** They just sat down. */
  fresh: boolean;
  caption: string;
  progress: number | null;
  /** Their study time today in words, empty under a minute. Null when they don't show it. */
  today: string | null;
  streak: number;
  streakDone: boolean;
  badgeId?: string;
  host: boolean;
  pairName?: string;
  burst?: Burst;
  canCheer: boolean;
  /** How often they got each of KINDS lately, with commas. Missing when they got none. */
  cheers?: string;
  busy: boolean;
  onCheer: (kind: Cheer, to: string) => void;
  onOpen: (id: string) => void;
}) {
  const badge = badgeId ? readBadge(badgeId) : null;
  const counts = cheers?.split(",").map(Number);
  const name = you ? `You (${who})` : who;
  return (
    <li ref={pauseOffScreen} className={cx("rm-tile", you && "is-you", status && `is-${status}`, fresh && "is-new", (canCheer || cheers) && "has-cheers")}>
      <button type="button" className="rm-desk" onClick={() => onOpen(id)} aria-label={`${name}, ${caption}. More about ${you ? "you" : who}`}>
        <span className={cx("rm-tile-body", washOf(status))}>
          <span className="rm-seat">
            {progress !== null && <Ring progress={progress} />}
            <Avatar name={who} src={avatarUrl ?? undefined} size="lg" presence={status && progress === null ? SEAT_RING[status] : undefined} />
            <StatusSign status={status} />
          </span>
          <span className="rm-tile-caption">{caption}</span>
          {note && (
            <span className="rm-tile-note" title={note}>
              {note}
            </span>
          )}
          {(today !== null || streak > 0 || badge) && (
            <span className="rm-facts">
              {today && <span>{today}</span>}
              {streak > 0 && (
                <span className={cx("rm-fact-streak", !streakDone && "is-open")} title={`${streak}-day streak${streakDone ? "" : ", today not done yet"}`}>
                  <Icon name="flame" size={14} /> {streak}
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
            <DemoDot id={id} />
            {subject ? ` \u00b7 ${subject}` : ""}
          </span>
          {pairName ? <span className="rm-host">With {pairName}</span> : host && <span className="rm-host">Host</span>}
        </span>
      </button>
      {(canCheer || cheers) && (
        <div className="rm-tile-cheers" role="group" aria-label={canCheer ? `Cheer ${who}` : `Cheers for ${you ? "you" : who}`}>
          {KINDS.map((kind, i) => {
            const count = counts?.[i] ?? 0;
            const label = `${CHEERS[kind].label}${count ? `, ${count} in the last hour` : ""}`;
            const inside = (
              <>
                <Icon name={CHEERS[kind].icon} size={12} />
                {count > 0 && <span aria-hidden="true">{count}</span>}
              </>
            );
            if (canCheer)
              return (
                <button key={kind} type="button" className="rm-tile-cheer" title={label} aria-label={label} disabled={busy} onClick={() => onCheer(kind, id)}>
                  {inside}
                </button>
              );
            // On your own tile, only what you got.
            return count > 0 && <span key={kind} className="rm-tile-cheer" role="img" title={label} aria-label={label}>{inside}</span>;
          })}
        </div>
      )}
      {burst && (
        <span key={burst.id} className="rm-burst" aria-hidden="true">
          <Icon name={burst.icon} size={14} /> {burst.text}
          {burst.from && <DemoDot id={burst.from} />}
        </span>
      )}
    </li>
  );
});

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
  /** Whose desk it shows at. */
  at: string;
  icon: IconName;
  text: string;
  /** Who sent it, for a cheer at someone's desk. */
  from?: string;
}

/** Cheers and what people do while the room is on screen, each for a moment. */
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
    const got = events.flatMap((e) => {
      const seen = e.id > before.id ? atDesk(e) : null;
      return seen ? [{ id: e.id, ...seen, from: e.target ? e.actor.id : undefined }] : [];
    });
    if (!got.length) return;
    const ids = new Set(got.map((b) => b.id));
    got.reverse();
    window.setTimeout(() => setBursts((b) => [...got, ...b]), 0);
    window.setTimeout(() => setBursts((b) => b.filter((x) => !ids.has(x.id))), BURST_MS);
  }, [roomId, events]);
  return bursts;
}
