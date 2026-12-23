"use client";

import { useEffect, useRef, useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, EmptyState, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { useLobby } from "@/lib/rooms/lobby";
import type { RoomsData } from "@/lib/rooms/server/queries";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import { useServerClock } from "@/lib/study-loop/clock";
import { Directory } from "./Directory";
import { MatesCard } from "./MatesCard";
import { RoomModals, type OpenModal } from "./RoomModals";
import { RoomStage } from "./RoomStage";
import { DeskCard, TimerCard } from "./RoomRail";
import "./rooms.css";

/** How many rooms the switcher in the header offers, the one you're in included. */
const SWITCHER = 4;

export function RoomsStudio({ data, invite }: { data: RoomsData; invite: string | null }) {
  const toaster = useToaster();
  const { room, link, online, mine, notice } = useRoom();
  const lobby = useLobby(data);
  const now = useServerClock();
  const [modal, setModal] = useState<OpenModal>(invite ? { kind: "code", code: invite } : null);
  const [busy, setBusy] = useState(false);

  /** Runs a change and says what went wrong, if anything. True when it worked. */
  async function run(change: () => Promise<unknown>, done?: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      await change();
      if (done) toaster.show({ tone: "success", title: done });
      return true;
    } catch (e) {
      toaster.show({ tone: "danger", title: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
      void lobby.refresh();
    }
  }

  async function join(to: { id: string } | { code: string }): Promise<boolean> {
    const ok = await run(() => roomStore.join(to));
    if (ok) window.scrollTo({ top: 0, behavior: "smooth" });
    return ok;
  }

  // The invite is in the form now; without this a refresh would ask again.
  useEffect(() => {
    if (invite) window.history.replaceState(null, "", "/rooms");
  }, [invite]);

  useEffect(() => {
    if (!notice) return;
    toaster.show({ tone: "info", title: notice });
    roomStore.dismissNotice();
  }, [notice, toaster]);

  // Say when the room moves between focus and break.
  const clock = room && now !== null ? roomClock(room.timer, now) : null;
  const at = room && clock ? `${room.id} ${clock.key}` : null;
  const phase = clock?.phase;
  const last = useRef(at);
  useEffect(() => {
    const [before, after] = [last.current?.split(" "), at?.split(" ")];
    last.current = at;
    if (!before || !after || before[0] !== after[0] || before[1] === after[1] || after[1] === "idle") return;
    toaster.show(phase === "break" ? { tone: "info", title: "Break time. Rest your eyes for a bit." } : { tone: "info", title: "Focus time. Everyone is on it together." });
  }, [at, phase, toaster]);

  const rooms = lobby.rooms ?? [];
  const others = rooms.filter((r) => r.known && r.id !== room?.id).slice(0, SWITCHER - 1);

  return (
    <main id="main" className="rm-main">
      <section aria-label={room ? "Your study room" : "Study rooms"} className="rm-head">
        <div className="rm-head-title">
          {room && (
            <span className={cx("rm-live", link !== "live" && "is-off")} role="status">
              <span className={cx("rm-live-dot", link === "live" && "st-live-pulse")} aria-hidden="true" />
              {link === "live" ? "Live" : link === "connecting" ? "Connecting" : "Reconnecting"}
            </span>
          )}
          <h1 className={cx("rm-title", !room && "is-plain")}>{room ? room.name : "Study rooms"}</h1>
          {room && (
            <span className="rm-meta-pill">
              <Icon name={room.privacy === "private" ? "lock" : "globe"} size={14} className="rm-brand" />
              <span>
                {link === "live" ? `${room.members.filter((m) => online.has(m.id)).length} online \u00b7 ` : ""}
                {room.members.length} of {room.capacity} seats taken
              </span>
            </span>
          )}
          {room && room.ownerId === data.viewer.id && (
            <button type="button" className="rm-create" onClick={() => setModal({ kind: "settings" })}>
              <Icon name="settings" size={14} />
              <span>Room settings</span>
            </button>
          )}
        </div>
        {others.length > 0 && (
          <div role="group" aria-label="Your rooms" className="rm-switch">
            {room && (
              <button type="button" aria-pressed="true" className="rm-switch-tab is-on">
                {room.privacy === "private" && <Icon name="lock" size={12} />}
                <span className="rm-truncate">{room.name}</span>
              </button>
            )}
            {others.map((r) => (
              <button key={r.id} type="button" aria-pressed="false" className="rm-switch-tab" disabled={busy || r.count >= r.capacity} onClick={() => void join({ id: r.id })}>
                {r.privacy === "private" && <Icon name="lock" size={12} />}
                <span className="rm-truncate">{r.name}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="rm-work">
        <section aria-label={room ? "People in this room" : "Take a seat"} className="rm-stage">
          {room ? (
            <RoomStage
              room={room}
              clock={clock}
              link={link}
              online={online}
              mine={mine}
              viewerId={data.viewer.id}
              busy={busy}
              onInvite={() => setModal({ kind: "invite" })}
              onLeave={() => void run(roomStore.leave)}
            />
          ) : (
            <EmptyState
              icon="users"
              className="rm-no-seat"
              title="Take a seat"
              body="Study next to others with one shared timer. Pick a room below or open your own."
              action={
                <div className="rm-no-seat-actions">
                  <Button variant="soft" icon="plus" onClick={() => setModal({ kind: "create" })}>
                    Create room
                  </Button>
                  <Button variant="ghost" onClick={() => setModal({ kind: "code", code: "" })}>
                    Join with a code
                  </Button>
                </div>
              }
            />
          )}
        </section>

        <aside aria-label="Timer, desk note and study mates" className="rm-rail">
          {room && <TimerCard room={room} clock={clock} viewerId={data.viewer.id} busy={busy} onAction={(a) => void run(() => roomStore.timer(a))} />}
          {room && (
            <DeskCard
              key={room.id}
              me={room.members.find((m) => m.id === data.viewer.id) ?? null}
              subjects={data.subjects}
              busy={busy}
              onSave={(subject, note) => run(() => roomStore.desk(subject, note), "Desk note updated.")}
            />
          )}
          <MatesCard
            viewer={data.viewer}
            mates={lobby.mates ?? []}
            firstRequests={data.requests}
            myRoomId={room?.id ?? null}
            busy={busy}
            onJoin={(id) => void join({ id })}
            onChanged={lobby.refresh}
          />
        </aside>
      </div>

      <Directory
        rooms={rooms}
        failed={lobby.failed}
        now={now}
        myRoomId={room?.id ?? null}
        busy={busy}
        onRetry={() => void lobby.refresh()}
        onJoin={(id) => void join({ id })}
        onCreate={() => setModal({ kind: "create" })}
        onCode={() => setModal({ kind: "code", code: "" })}
      />

      <RoomModals open={modal} room={room} busy={busy} onOpen={setModal} onRun={run} onJoin={join} />
    </main>
  );
}
