"use client";

import { useState } from "react";
import { DemoDot } from "@/components/rooms/DemoDot";
import { StatusSign } from "@/components/rooms/StatusSign";
import { Avatar, Button, Dialog, Icon, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { hostApi, matesApi, privacyApi, roomsApi } from "@/lib/rooms/api";
import { nextBadge, readBadge } from "@/lib/rooms/badges";
import { isDemo } from "@/lib/rooms/demo-id";
import { CHEERS, minutesIn, sinceRead } from "@/lib/rooms/lively";
import { SEAT_LABEL, SEAT_RING, type SeatStatus } from "@/lib/rooms/seats";
import { roomStore } from "@/lib/rooms/store";
import type { Cheer, RoomMember, StudyRoom } from "@/lib/rooms/types";

const KINDS: Cheer[] = ["wave", "clap", "strong", "fire"];
type Asking = "remove" | "block" | "host" | null;

/** One person at their desk: what they show, and what you can do together. */
export function PersonModal({
  room,
  person: m,
  status,
  viewerId,
  now,
  busy,
  onRun,
  onCheer,
  onPrivacy,
  onClose,
}: {
  room: StudyRoom;
  person: RoomMember;
  status: SeatStatus | null;
  viewerId: string;
  now: number | null;
  busy: boolean;
  onRun: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  onCheer: (kind: Cheer | "nudge", to: string) => void;
  onPrivacy: () => void;
  onClose: () => void;
}) {
  const [asking, setAsking] = useState<Asking>(null);
  const you = m.id === viewerId;
  const host = room.ownerId === viewerId;
  const act = (change: () => Promise<unknown>, done?: string) => onRun(() => roomStore.act(change), done);
  const minutes = now === null ? null : minutesIn(m, status, now);
  const today = m.todaySeconds == null ? null : m.todaySeconds + (status === "focus" && now !== null ? sinceRead(room, now) : 0);
  const badges = (m.badges ?? []).flatMap((id) => readBadge(id) ?? []);
  const next = you && room.mine ? nextBadge(room.mine) : null;
  const ask = room.pairAsks?.find((a) => a.from === m.id);
  const paired = room.pair?.with === m.id;
  const facts: [string, string][] = [];
  if (today !== null) facts.push(["Today", formatMinutes(Math.floor(today / 60))]);
  if (m.streak) facts.push(["Streak", `${m.streak.days} ${m.streak.days === 1 ? "day" : "days"}`]);
  if (!you && m.named) facts.push(["Together", `${m.daysTogether ?? 0} ${m.daysTogether === 1 ? "day" : "days"}`]);

  return (
    <>
      <Modal open title={you ? "Your desk" : m.name} description={m.subject ?? undefined} size="sm" onClose={onClose}>
        <div className="rm-form">
          <div className="rm-person">
            <span className="rm-seat">
              <Avatar name={m.name} src={m.avatarUrl ?? undefined} size="lg" presence={status ? SEAT_RING[status] : undefined} />
              <StatusSign status={status} />
            </span>
            <div className="st-min0">
              <p className="rm-person-status">
                <DemoDot id={m.id} />
                {status ? SEAT_LABEL[status] : "Connecting"}
                {minutes !== null && ` for ${minutes < 1 ? "less than a minute" : formatMinutes(minutes)}`}
              </p>
              {m.note && <p className="rm-inv-line">{m.note}</p>}
              {!!m.cheers && (
                <p className="rm-inv-line">
                  {m.cheers} {m.cheers === 1 ? "cheer" : "cheers"} here lately
                </p>
              )}
            </div>
          </div>
          {m.blocked && <p className="rm-inv-line">You don{"\u2019"}t see each other here. You can change who you blocked in Settings.</p>}
          {facts.length > 0 && (
            <dl className="rm-person-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {badges.length > 0 && (
            <ul className="rm-badges" aria-label="Badges">
              {badges.map((b) => (
                <li key={b.id}>
                  <Icon name={b.icon} size={14} /> {b.name}
                </li>
              ))}
            </ul>
          )}
          {next && (
            <div className="rm-next">
              <div className="rm-row">
                <span>
                  <Icon name={next.icon} size={14} /> Next: {next.name}
                </span>
                <span className="rm-meta">{next.left}</span>
              </div>
              <div className="rm-together-track" role="progressbar" aria-label={`Progress to ${next.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(next.progress)}>
                <div style={{ width: `${next.progress}%` }} />
              </div>
            </div>
          )}
          {m.canCheer && (
            <div className="rm-choice">
              <div className="rm-choice-row" role="group" aria-label={`Cheer ${m.name}`}>
                {KINDS.map((kind) => (
                  <Button key={kind} size="sm" variant="soft" disabled={busy} onClick={() => onCheer(kind, m.id)}>
                    <Icon name={CHEERS[kind].icon} size={14} /> {CHEERS[kind].label}
                  </Button>
                ))}
              </div>
              {status === "focus" && !isDemo(m.id) && <p className="sb-hint">They{"\u2019"}re focusing. They{"\u2019"}ll see it quietly, and hear about it at their break.</p>}
            </div>
          )}
          {!you && !m.blocked && room.events && (
            <div className="rm-form-actions sb-sheet-actions">
              {paired ? (
                <Button className="sb-sheet-main" variant="soft" disabled={busy} onClick={() => void act(roomsApi.endPair)}>
                  End side by side
                </Button>
              ) : ask ? (
                <Button className="sb-sheet-main" disabled={busy} onClick={() => void act(() => roomsApi.answerPair(ask.id, true))}>
                  Accept: study side by side
                </Button>
              ) : (
                m.canAsk && (
                  <Button className="sb-sheet-main" disabled={busy || room.pairAsked?.includes(m.id)} onClick={() => void act(() => roomsApi.askPair(m.id), `Asked ${m.name}. You\u2019ll see their answer here.`)}>
                    {room.pairAsked?.includes(m.id) ? "Asked to study side by side" : "Study side by side"}
                  </Button>
                )
              )}
              {m.canCheer && status !== "focus" && (
                <Button variant="soft" className="sb-sheet-main" disabled={busy} onClick={() => onCheer("nudge", m.id)}>
                  Nudge to focus
                </Button>
              )}
              {m.friend === "asking" ? (
                <Button variant="soft" className="sb-sheet-main" disabled={busy} onClick={() => void act(() => matesApi.acceptFrom(viewerId, m.id), `You and ${m.name} are study mates.`)}>
                  Accept friend request
                </Button>
              ) : m.friend === "asked" ? (
                <Button variant="ghost" className="sb-sheet-main" disabled>
                  Friend request sent
                </Button>
              ) : (
                m.friend !== "friends" &&
                m.canAsk && (
                  <Button variant="ghost" className="sb-sheet-main" disabled={busy} onClick={() => void act(() => matesApi.ask(m), `Friend request sent to ${m.name}.`)}>
                    Add friend
                  </Button>
                )
              )}
            </div>
          )}
          {you && room.events && (
            <button type="button" className="rm-quiet-link" onClick={onPrivacy}>
              <Icon name="eye" size={14} /> Choose what others see
            </button>
          )}
          {!you && !m.blocked && !isDemo(m.id) && room.events && (
            <div className="rm-person-more">
              {host && (
                <>
                  <button type="button" className="rm-quiet-link" onClick={() => setAsking("host")}>
                    Make host
                  </button>
                  <button type="button" className="rm-quiet-link is-danger" onClick={() => setAsking("remove")}>
                    Remove from room
                  </button>
                </>
              )}
              <button type="button" className="rm-quiet-link is-danger" onClick={() => setAsking("block")}>
                Block
              </button>
            </div>
          )}
        </div>
      </Modal>
      <Dialog
        open={asking === "remove"}
        title={`Remove ${m.name} from ${room.name}?`}
        body={"They can\u2019t come back until you let them, in Host tools. If they\u2019re focusing, they go on in another room and lose nothing."}
        cancelLabel="Keep them"
        confirmLabel="Remove"
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          onClose();
          void act(() => hostApi.remove(room.id, m.id), `${m.name} was removed.`);
        }}
      />
      <Dialog
        open={asking === "host"}
        title={`Make ${m.name} the host?`}
        body={`They\u2019ll run ${room.name} from now on. Only they can give it back.`}
        cancelLabel="Stay host"
        confirmLabel="Make host"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          onClose();
          void act(() => hostApi.handOver(room.id, m.id), `${m.name} is the host now.`);
        }}
      />
      <Dialog
        open={asking === "block"}
        title={`Block ${m.name}?`}
        body={`You won\u2019t see each other in rooms, and neither of you can cheer, pair up or send requests.${m.friend === "friends" ? " You\u2019ll also stop being study mates." : ""} They aren\u2019t told. You can undo it in Settings.`}
        cancelLabel="Cancel"
        confirmLabel="Block"
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          onClose();
          void act(() => privacyApi.block(m.id), `${m.name} is blocked.`);
        }}
      />
    </>
  );
}
