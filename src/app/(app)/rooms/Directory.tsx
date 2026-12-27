"use client";

import { Avatar, EmptyState, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import { roomClock } from "@/lib/rooms/timer";
import type { RoomListing } from "@/lib/rooms/types";

/** Rooms in the sidebar's short list. */
const LISTED = 3;

/** Brings the whole directory at the bottom of the page into view. */
export function toDirectory() {
  document.getElementById("explore-rooms")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

/** The first few rooms next to the people, for whoever doesn't scroll down to the directory (Anudeep). Wide screens only. */
export function ExploreCard({ rooms, now, myRoomId, busy, onJoin }: { rooms: RoomListing[]; now: number | null; myRoomId: string | null; busy: boolean; onJoin: (id: string) => void }) {
  const others = rooms.filter((r) => r.id !== myRoomId);
  return (
    <section className="rm-card rm-explore-card" aria-label="Rooms to explore">
      <div className="rm-row">
        <h2 className="rm-card-title rm-sm">Explore study rooms</h2>
        {others.length > 0 && (
          <button type="button" className="rm-quiet-link" onClick={toDirectory}>
            {others.length > LISTED ? `See all ${rooms.length}` : "See all"}
          </button>
        )}
      </div>
      {others.length === 0 ? (
        <p className="rm-mate-empty">No other rooms are open. Create one and others can join you.</p>
      ) : (
        <ul>
          {others.slice(0, LISTED).map((r) => {
            const { full, phase } = stateOf(r, now);
            return (
              <li key={r.id}>
                <div className="st-min0">
                  <div className="rm-explore-name">
                    <Icon name={r.privacy === "private" ? "lock" : "globe"} size={12} className="rm-muted" />
                    <p className="rm-mate-name" title={r.name}>
                      {r.name}
                    </p>
                  </div>
                  <p className="rm-mate-note">
                    {r.count} of {r.capacity} seats{phase && ` \u00b7 ${phase}`}
                  </p>
                </div>
                {r.hall ? (
                  <span className="rm-meta">Focus to join</span>
                ) : (
                  <button type="button" className="rm-join" disabled={busy || full || r.locked} aria-label={`${r.known ? "Rejoin" : "Join"} ${r.name}`} onClick={() => onJoin(r.id)}>
                    {r.locked ? "Locked" : full ? "Full" : r.known ? "Rejoin" : "Join"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Whether a room is full, and what its shared timer does. */
function stateOf(room: RoomListing, now: number | null) {
  const clock = now !== null && room.count > 0 ? roomClock(room.timer, now) : null;
  const phase = !clock || clock.state === "idle" ? null : clock.state === "paused" ? "Paused" : `${clock.phase === "break" ? "Break" : "Focus"} ${formatClock(clock.left)}`;
  return { full: room.count >= room.capacity, phase };
}

/** Every room the student can walk into: public ones, and private ones they know. */
export function Directory({
  rooms,
  failed,
  now,
  myRoomId,
  busy,
  onRetry,
  onJoin,
  onCreate,
  onCode,
}: {
  rooms: RoomListing[];
  failed: boolean;
  now: number | null;
  myRoomId: string | null;
  busy: boolean;
  onRetry: () => void;
  onJoin: (id: string) => void;
  onCreate: () => void;
  onCode: () => void;
}) {
  const onlyHalls = rooms.length > 0 && rooms.every((r) => r.hall);
  const people = rooms.reduce((n, r) => n + r.count, 0);
  return (
    <section id="explore-rooms" aria-label="Explore study rooms" className="rm-explore">
      <div className="rm-explore-head">
        <div className="rm-explore-title">
          <h2 className="rm-h2">Explore study rooms</h2>
          {rooms.length > 0 && (
            <span className="rm-count">
              {people} {people === 1 ? "person" : "people"} in {rooms.length} {rooms.length === 1 ? "room" : "rooms"}
            </span>
          )}
        </div>
        <div className="rm-explore-actions">
          <button type="button" className="rm-create" onClick={onCode}>
            <Icon name="lock" size={14} />
            <span>Join with a code</span>
          </button>
          <button type="button" className="rm-create" onClick={onCreate}>
            <Icon name="plus" size={14} />
            <span>Create room</span>
          </button>
        </div>
      </div>

      {failed && (
        <p className="rm-stale" role="alert">
          <Icon name="alert" size={16} />
          <span>The room list isn{"\u2019"}t updating. Check your connection.</span>
          <button type="button" className="rm-join" onClick={onRetry}>
            Try again
          </button>
        </p>
      )}

      {rooms.length === 0 && !failed ? (
        <EmptyState
          icon="users"
          title="No rooms are open"
          body="Open the first one. Others can join you from here."
        />
      ) : (
        <ul className="rm-cards">
          {rooms.map((r) => (
            <RoomCard key={r.id} room={r} now={now} active={r.id === myRoomId} busy={busy} onJoin={() => onJoin(r.id)} />
          ))}
          {onlyHalls && (
            <li className="rm-room-none">
              <EmptyState icon="users" title="No other rooms are open" body="Create one and others can join you from here." />
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

function RoomCard({ room, now, active, busy, onJoin }: { room: RoomListing; now: number | null; active: boolean; busy: boolean; onJoin: () => void }) {
  const { full, phase } = stateOf(room, now);
  return (
    <li className={cx("rm-room", active && "is-active")}>
      <div className="rm-room-top">
        <div className="rm-room-id">
          <div className="rm-room-name">
            <Icon name={room.privacy === "private" ? "lock" : "globe"} size={16} className={active ? "rm-brand" : "rm-muted"} />
            <h3>{room.name}</h3>
          </div>
          <p>
            {room.privacy === "private" ? "Private" : "Public"} {"\u00b7"} {room.hall ? "Your own timer" : `${room.timer.focusMinutes} / ${room.timer.breakMinutes}`}
            {phase && ` \u00b7 ${phase}`}
            {room.hall && !!room.focusing && ` \u00b7 ${room.focusing} focusing`}
          </p>
          {room.hall && <p>For everyone, whatever your goal. You join when you start focusing.</p>}
        </div>
        {active ? (
          <span className="rm-badge is-joined">
            <Icon name="check" size={12} />
            Joined
          </span>
        ) : room.locked ? (
          <span className="rm-badge is-soon">
            <Icon name="lock" size={12} />
            Locked
          </span>
        ) : full ? (
          <span className="rm-badge is-soon">Full</span>
        ) : room.count > 0 ? (
          <span className="rm-badge is-live">
            <span className="rm-live-dot" aria-hidden="true" />
            Live
          </span>
        ) : (
          <span className="rm-badge is-soon">Empty</span>
        )}
      </div>
      <div className="rm-room-foot">
        <div className="rm-room-people">
          {room.faces.length > 0 && (
            <span className="sb-avatar-stack">
              {room.faces.slice(0, 3).map((f) => (
                <Avatar key={f.id} size="sm" name={f.name} src={f.avatarUrl ?? undefined} />
              ))}
            </span>
          )}
          <span className="rm-meta">
            {room.count} of {room.capacity} seats
          </span>
        </div>
        {active ? (
          <span className="rm-active">Active room</span>
        ) : room.hall ? (
          <span className="rm-meta">Focus to join</span>
        ) : (
          <button type="button" className="rm-join" disabled={busy || full || room.locked} aria-label={`${room.known ? "Rejoin" : "Join"} ${room.name}`} onClick={onJoin}>
            {room.known ? "Rejoin" : "Join room"}
          </button>
        )}
      </div>
    </li>
  );
}
