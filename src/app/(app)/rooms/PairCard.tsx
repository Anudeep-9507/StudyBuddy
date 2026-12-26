"use client";

import { Avatar, Button } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { sinceRead } from "@/lib/rooms/lively";
import type { SeatStatus } from "@/lib/rooms/seats";
import type { StudyRoom } from "@/lib/rooms/types";

/** Who you study side by side with, or who would like to. */
export function PairCard({
  room,
  viewerId,
  statuses,
  now,
  busy,
  onAnswer,
  onEnd,
}: {
  room: StudyRoom;
  viewerId: string;
  statuses: ReadonlyMap<string, SeatStatus | null>;
  now: number | null;
  busy: boolean;
  onAnswer: (id: string, accept: boolean, name: string) => void;
  onEnd: () => void;
}) {
  const find = (id: string) => room.members.find((m) => m.id === id);
  const asks = (room.pairAsks ?? []).flatMap((a) => {
    const from = find(a.from);
    return from ? [{ ...a, person: from }] : [];
  });
  const pair = room.pair ? find(room.pair.with) : undefined;
  const both = statuses.get(viewerId) === "focus" && pair !== undefined && statuses.get(pair.id) === "focus";
  const seconds = (room.pair?.seconds ?? 0) + (both && now !== null ? sinceRead(room, now) : 0);
  if (!asks.length && !pair) return null;
  return (
    <section className="rm-card rm-pairing" aria-label="Side by side" aria-live="polite">
      {asks.map((a) => (
        <div key={a.id} className="rm-pairing-row">
          <Avatar name={a.person.name} src={a.person.avatarUrl ?? undefined} size="sm" />
          <p>
            <strong>{a.person.name}</strong> would like to study side by side with you.
          </p>
          <div className="rm-people-actions">
            <Button size="sm" disabled={busy} onClick={() => onAnswer(a.id, true, a.person.name)}>
              Accept
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAnswer(a.id, false, a.person.name)}>
              Not now
            </Button>
          </div>
        </div>
      ))}
      {pair && (
        <div className="rm-pairing-row">
          <Avatar name={pair.name} src={pair.avatarUrl ?? undefined} size="sm" />
          <p>
            <strong>You and {pair.name}</strong>
            <br />
            {seconds < 60 ? (both ? "Focusing side by side" : "Side by side. Time counts while you both focus.") : `${formatMinutes(Math.floor(seconds / 60))} focused side by side`}
          </p>
          <div className="rm-people-actions">
            <Button size="sm" variant="ghost" disabled={busy} onClick={onEnd}>
              End
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
