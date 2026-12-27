"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar, Button, Icon, Modal } from "@/components/ui";
import { formatClock } from "@/lib/format";
import { roomsApi } from "@/lib/rooms/api";
import { peopleNames } from "@/lib/rooms/lively";
import { readInvite } from "@/lib/rooms/reads";
import { roomClock } from "@/lib/rooms/timer";
import type { OpenedInvite, RoomInvite, RoomListing, StudyRoom } from "@/lib/rooms/types";
import { createClient } from "@/lib/supabase/client";

/** People drawn beside the student's own seat; the rest are a number. */
const FACES = 4;

/** "Maya", "Maya and Ravi", "Maya, Ravi and 3 others". Whoever doesn't show their name is counted. */
const names = ({ faces, count }: RoomInvite) => peopleNames(Array.from({ length: count }, (_, i) => ({ name: faces[i]?.name ?? "Someone", named: !!faces[i] && faces[i].name !== "Someone" })));

/** What opening an invite link shows: the room, who is in it and the seat waiting there, to accept or not. */
export function InviteModal({
  opened,
  viewer,
  current,
  now,
  lobby,
  busy,
  onAccept,
  onCode,
  onClose: close,
}: {
  opened: OpenedInvite;
  viewer: { name: string; avatarUrl?: string };
  /** The room they sit in now, which they would leave. */
  current: StudyRoom | null;
  now: number | null;
  lobby: RoomListing[] | null;
  busy: boolean;
  onAccept: (roomName?: string) => void;
  onCode: () => void;
  onClose: () => void;
}) {
  const { code } = opened;
  /** Takes it out of the bell, too. Best effort: it goes by itself after a while. */
  const answered = () => void roomsApi.answerInvite(code).catch(() => {});
  const onClose = () => {
    answered();
    close();
  };
  const [room, setRoom] = useState(opened.room);

  // People come and go while the invite is open; the lobby says when.
  const seen = useRef(lobby);
  useEffect(() => {
    if (seen.current === lobby) return;
    seen.current = lobby;
    let live = true;
    readInvite(createClient(), code).then(
      (r) => live && setRoom(r),
      () => {
        // What is shown stays; accepting it checks again.
      },
    );
    return () => {
      live = false;
    };
  }, [lobby, code]);

  if (room === null)
    return (
      <Modal open title="This invite doesn&rsquo;t work any more" size="sm" onClose={onClose}>
        <div className="rm-form">
          <p className="rm-inv-line">The room was closed, or part of the link is missing. Ask your friend to send it again.</p>
          <div className="rm-form-actions sb-sheet-actions">
            <Button data-autofocus className="sb-sheet-main" onClick={onClose}>
              See open rooms
            </Button>
            <Button variant="ghost" onClick={onCode}>
              Enter a code
            </Button>
          </div>
        </div>
      </Modal>
    );

  const full = room !== undefined && room.count >= room.capacity;
  const locked = room?.locked === true;
  return (
    <Modal
      open
      title={room?.mine ? "Go back to your room?" : "You\u2019re invited to study together"}
      description={room ? undefined : "A seat is waiting for you in a study room."}
      size="sm"
      onClose={onClose}
    >
      <div className="rm-form">
        {room && <Ticket room={room} viewer={viewer} now={now} full={full} />}
        {locked && <p className="rm-inv-line">The host lets nobody new in right now. Ask them to open it.</p>}
        {current && current.id !== room?.id && !locked && !full && (
          <p className="rm-inv-line">
            You{"\u2019"}ll leave {current.name} when you accept.
          </p>
        )}
        <div className="rm-form-actions sb-sheet-actions">
          <Button data-autofocus className="sb-sheet-main" disabled={busy || full || locked} onClick={() => onAccept(room?.name)}>
            {locked ? "Room is locked" : full ? "Room is full" : room?.mine ? "Take my seat" : "Accept invite"}
          </Button>
          <Button variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
            Not now
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Ticket({ room, viewer, now, full }: { room: RoomInvite; viewer: { name: string; avatarUrl?: string }; now: number | null; full: boolean }) {
  const { focusMinutes, breakMinutes } = room.timer;
  const clock = now !== null && room.count > 0 ? roomClock(room.timer, now) : null;
  const shown = room.faces.slice(0, FACES);
  const more = room.count - shown.length;
  return (
    <section className="rm-inv" aria-label={`Study room ${room.name}`}>
      <div className="rm-inv-top">
        <p className="rm-inv-host">
          <Icon name={room.privacy === "private" ? "lock" : "globe"} size={14} />
          {room.privacy === "private" ? "Private" : "Public"} room{room.mine || !room.host ? "" : `, hosted by ${room.host}`}
        </p>
        <h3 className="rm-inv-name">{room.name}</h3>
        <div className="rm-inv-seats" aria-hidden="true">
          {shown.map((p) => (
            <Avatar key={p.id} name={p.name} src={p.avatarUrl ?? undefined} />
          ))}
          {more > 0 && <span className="rm-inv-more">+{more}</span>}
          {!full && (
            <span className="rm-inv-yours">
              <Avatar name={viewer.name} src={viewer.avatarUrl} />
            </span>
          )}
        </div>
        <p className="rm-inv-who">
          {full
            ? "Every seat is taken. You can join as soon as someone leaves."
            : room.count === 0
              ? "Nobody is inside yet. You\u2019d be the first."
              : `${names(room)} ${room.count === 1 ? "is" : "are"} inside. The next seat is yours.`}
        </p>
      </div>
      <dl className="rm-inv-facts">
        <div>
          <dt>Timer</dt>
          <dd>{!room.host ? "Your own" : !clock || clock.state === "idle" ? "Not started" : clock.state === "paused" ? "Paused" : `${clock.phase === "break" ? "Break" : "Focus"} ${formatClock(clock.left)}`}</dd>
        </div>
        <div>
          <dt>Focus / break</dt>
          <dd>
            {room.host ? `${focusMinutes} / ${breakMinutes} min` : "Up to you"}
          </dd>
        </div>
        <div>
          <dt>Seats</dt>
          <dd>
            {room.count} of {room.capacity}
          </dd>
        </div>
      </dl>
    </section>
  );
}
