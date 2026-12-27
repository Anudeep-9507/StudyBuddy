"use client";

import { useEffect, useRef, useState } from "react";
import { OutsideNote } from "@/components/rooms/OutsideNote";
import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { useLobby } from "@/lib/rooms/lobby";
import type { RoomsData } from "@/lib/rooms/server/queries";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import { roomsApi } from "@/lib/rooms/api";
import { CHEERS, commonPeople, commonRoom, peopleLine } from "@/lib/rooms/lively";
import { isDemo } from "@/lib/rooms/demo-id";
import { useDemoPeople } from "@/lib/rooms/demo-mode";
import { seatStatuses } from "@/lib/rooms/seats";
import type { Cheer, OpenedInvite } from "@/lib/rooms/types";
import { useServerClock } from "@/lib/study-loop/clock";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import { useStreak } from "@/lib/study-loop/streak-store";
import { Directory, ExploreCard, toDirectory } from "./Directory";
import { MatesCard } from "./MatesCard";
import { RoomModals, type OpenModal } from "./RoomModals";
import { PairCard } from "./PairCard";
import { PersonModal } from "./PersonModal";
import { RoomNews } from "./RoomNews";
import { FaceModal } from "./FaceModal";
import { CommonStage, RoomStage, StageLoading } from "./RoomStage";
import { Together } from "./Together";
import { DeskCard, HallCard, RoomActions, TimerCard } from "./RoomRail";
import "./rooms.css";

/** How many rooms the switcher in the header offers, the one you're in included. */
const SWITCHER = 4;

export function RoomsStudio({ data, invite }: { data: RoomsData; invite: OpenedInvite | null }) {
  const toaster = useToaster();
  const { room, known, link, online, mine, notice } = useRoom();
  const lobby = useLobby(data);
  const now = useServerClock();
  /** The same with the simulated people, for everything that is shown. What is sent or decided goes by the real `room`. */
  const demo = useDemoPeople({ shown: lobby.demo, room, rooms: lobby.rooms, online }, data.viewer.id, now);
  const [modal, setModal] = useState<OpenModal>(invite && !invite.room?.seated ? { kind: "invited", invite } : null);
  const [busy, setBusy] = useState(false);
  /** The room they are asked about leaving. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const focus = useSharedFocus();
  const streak = useStreak()?.streak;
  const phase = focus && now !== null ? focusState(focus, now).phase : null;
  /** While their timer runs, leaving their room moves them to the common room. Once a break or the timer is over, it keeps no seat. */
  const movesOn = (phase === "focus" || phase === "break") && streak?.autoRoom === true;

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

  /** Rooms are picked and made at the bottom of the page; the room itself is at the top. */
  const [top, setTop] = useState(0);
  const toTop = () => setTop((n) => n + 1);
  const went = useRef(0);
  const closed = modal === null;
  useEffect(() => {
    // A form that closes gives the focus back to its button, which scrolls there. So this comes after.
    if (!closed || went.current === top) return;
    went.current = top;
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [top, closed]);

  async function join(to: { id: string } | { code: string }, done?: string): Promise<boolean> {
    const ok = await run(() => roomStore.join(to), done);
    if (ok) toTop();
    return ok;
  }

  // Opened from the bell or a toast while this page is open.
  const [opened, setOpened] = useState(invite);
  if (invite !== opened) {
    setOpened(invite);
    if (invite && !invite.room?.seated) setModal({ kind: "invited", invite });
  }

  // An invite stays in the address until it is answered, so a refresh asks again until then.
  const inviteOpen = modal?.kind === "invited";
  useEffect(() => {
    if (invite && !inviteOpen) window.history.replaceState(null, "", "/rooms");
  }, [invite, inviteOpen]);
  const alreadyIn = invite?.room?.seated ? invite.room.name : null;
  useEffect(() => {
    if (alreadyIn) toaster.show({ tone: "info", title: `You\u2019re already in ${alreadyIn}.` });
  }, [alreadyIn, toaster]);

  useEffect(() => {
    if (!notice) return;
    toaster.show({ tone: "info", title: notice });
    roomStore.dismissNotice();
  }, [notice, toaster]);

  /** Whose desk is open. */
  const [personId, setPerson] = useState<string | null>(null);
  const person = demo.room?.members.find((m) => m.id === personId) ?? null;
  const act = (change: () => Promise<unknown>, done?: string) => run(() => roomStore.act(change), done);
  const cheer = (kind: Cheer | "nudge", to?: string) => {
    const name = demo.room?.members.find((m) => m.id === to)?.name;
    // A cheer shows on their desk; a nudge shows nowhere here.
    // One for everyone shows on your own desk, which can be out of sight on a phone.
    const desk = document.querySelector(".rm-stage .rm-tile.is-you")?.getBoundingClientRect();
    const seen = desk !== undefined && desk.bottom > 0 && desk.top < window.innerHeight;
    const done = kind === "nudge" ? `You nudged ${name}.` : personId ? `${CHEERS[kind].label}: sent to ${name}.` : !to && !seen ? `${CHEERS[kind].label}: sent to everyone.` : undefined;
    // The database knows nobody of the demo people. For everyone, it still reaches the real ones.
    const here = to ? isDemo(to) : demo.count > 0 && (room?.members.length ?? 0) < 2;
    if (demo.count > 0 && kind !== "nudge" && (here || !to)) demo.cheer(kind, to, !here);
    if (here) {
      if (done) toaster.show({ tone: "success", title: done });
      return;
    }
    void act(() => roomsApi.signal(kind, to), done);
  };

  const clock = room && now !== null ? roomClock(room.timer, now) : null;
  const statuses = seatStatuses({ room: demo.room, clock, now, link, online: demo.online, mine, viewerId: data.viewer.id });
  const focusing = new Set([...statuses].flatMap(([id, s]) => (s === "focus" ? [id] : [])));
  const rooms = demo.rooms ?? [];
  const common = commonRoom(rooms);
  const commonName = common?.name ?? "The Common Room";
  const everyone = commonPeople(common, 0);
  /** Someone at a tile who isn't in the room you're in. */
  const face = person ? null : [...(common?.faces ?? []), ...(common?.moved?.faces ?? []), ...(common?.demo ?? [])].find((f) => f.id === personId);
  // Whoever left while their card was open: it doesn't come back by itself when they do.
  if (personId !== null && !person && !face) setPerson(null);
  const seat = !focus
    ? { name: "Start focusing", note: "This seat is yours, you join by yourself" }
    : streak?.autoRoom === false
      ? { name: "Your seat", note: "\u201cFocus in a study room\u201d is off" }
      : phase === "break"
        ? { name: "Your seat", note: "You\u2019re on a break. You join when you focus again" }
        : phase === "break-over"
          ? { name: "Go on focusing", note: "Your break is over. You join when you focus again" }
          : phase === "done"
            ? { name: "Start focusing", note: "Your timer is done. You join with the next one" }
            : { name: "Your seat", note: "Your timer is on. Taking your seat\u2026" };
  const others = rooms.filter((r) => r.known && !r.hall && r.id !== room?.id).slice(0, SWITCHER - 1);

  return (
    <main id="main" className={cx("rm-main", !room && "is-out")}>
      <section aria-label={room ? "Your study room" : "Study rooms"} className="rm-head">
        <div className="rm-head-title">
          {room && (
            <span className={cx("rm-live", link !== "live" && "is-off")} role="status">
              <span className={cx("rm-live-dot", link === "live" && "st-live-pulse")} aria-hidden="true" />
              {link === "live" ? "Live" : link === "connecting" ? "Connecting" : "Reconnecting"}
            </span>
          )}
          <h1 className="rm-title">{room ? room.name : commonName}</h1>
          {demo.room && (
            <span className="rm-meta-pill">
              <Icon name={demo.room.privacy === "private" || demo.room.rules?.locked ? "lock" : "globe"} size={14} className="rm-brand" />
              <span>
                {demo.room.rules?.locked ? "Locked \u00b7 " : ""}
                {link === "live" ? `${demo.room.members.filter((m) => demo.online.has(m.id)).length} online \u00b7 ` : ""}
                {demo.room.members.length} of {demo.room.capacity} seats taken
              </span>
            </span>
          )}
          {!room && (
            <span className="rm-meta-pill">
              <Icon name="globe" size={14} className="rm-brand" />
              <span>{peopleLine(everyone.count, everyone.focusing)}</span>
            </span>
          )}
          <button type="button" className="rm-create rm-to-explore" onClick={toDirectory}>
            <Icon name="search" size={14} />
            <span>Explore rooms</span>
          </button>
          {room?.events && (
            <button type="button" className="rm-create" onClick={() => setModal({ kind: "privacy" })}>
              <Icon name="eye" size={14} />
              <span>What others see</span>
            </button>
          )}
          {room && room.ownerId === data.viewer.id && (
            <>
              <button type="button" className="rm-create" onClick={() => setModal({ kind: "settings" })}>
                <Icon name="settings" size={14} />
                <span>Room settings</span>
              </button>
              {room.rules && (
                <button type="button" className="rm-create" onClick={() => setModal({ kind: "host" })}>
                  <Icon name="shield" size={14} />
                  <span>Host tools</span>
                </button>
              )}
            </>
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
        <section aria-label={`People in ${room ? "this room" : commonName}`} className="rm-stage">
          {!room && <OutsideNote />}
          {room && demo.room ? (
            <RoomStage
              // Switching the demo people on or off is no news.
              key={demo.count > 0 ? "demo" : "room"}
              room={demo.room}
              listing={rooms.find((r) => r.id === room.id)}
              now={now}
              statuses={statuses}
              viewerId={data.viewer.id}
              busy={busy}
              onCheer={cheer}
              onInvite={room.inviteCode ? () => setModal({ kind: "invite" }) : undefined}
              onPerson={setPerson}
            />
          ) : !known ? (
            <StageLoading />
          ) : (
            <CommonStage room={common} now={now} viewerId={data.viewer.id} seat={seat} everyone={demo.count > 0} onPerson={setPerson} />
          )}
          {demo.room?.today !== undefined && <Together key={demo.count > 0 ? "demo-total" : "room-total"} room={demo.room} real={demo.count > 0 && room?.ownerId === null ? room : null} viewerId={data.viewer.id} focusing={focusing} now={now} />}
          {room && room.ownerId !== null && everyone.count > 0 && (
            <section className="rm-common" aria-label={`People in ${commonName}`}>
              <div className="rm-common-head">
                <h2 className="rm-h2">{commonName}</h2>
                <span className="rm-meta">{peopleLine(everyone.count, everyone.focusing)}</span>
              </div>
              <CommonStage room={common} now={now} viewerId={data.viewer.id} seat={null} onPerson={setPerson} />
            </section>
          )}
        </section>

        <aside aria-label="Timer, room buttons, desk note and study mates" className="rm-rail">
          {room && (
            <PairCard
              room={room}
              viewerId={data.viewer.id}
              statuses={statuses}
              now={now}
              busy={busy}
              onAnswer={(id, accept, name) => void act(() => roomsApi.answerPair(id, accept), accept ? `You and ${name} are side by side now.` : undefined)}
              onEnd={() => void act(roomsApi.endPair)}
            />
          )}
          {room && room.ownerId !== null && <TimerCard room={room} clock={clock} viewerId={data.viewer.id} busy={busy} onAction={(a) => void run(() => roomStore.timer(a))} />}
          <ExploreCard rooms={rooms} now={now} myRoomId={room?.id ?? null} busy={busy} onJoin={(id) => void join({ id })} />
          <div className="rm-rail-actions">
            <button type="button" className="rm-create" onClick={() => setModal({ kind: "code", code: "" })}>
              <Icon name="lock" size={14} />
              <span>Join with a code</span>
            </button>
            <button type="button" className="rm-create" onClick={() => setModal({ kind: "create" })}>
              <Icon name="plus" size={14} />
              <span>Create room</span>
            </button>
          </div>
          {room?.ownerId === null && (
            <HallCard
              room={room}
              viewerId={data.viewer.id}
              now={now}
              busy={busy}
              onStart={(minutes) => void act(() => roomsApi.startSprint(minutes))}
              onJoin={(id) => void act(() => roomsApi.joinSprint(id))}
            />
          )}
          {demo.room && <RoomActions room={demo.room} busy={busy} onInvite={demo.room.inviteCode ? () => setModal({ kind: "invite" }) : undefined} onCheer={(kind) => cheer(kind)} onLeave={() => (movesOn ? setLeaving(demo.room!.id) : void run(roomStore.leave))} />}
          {demo.room?.events && <RoomNews room={demo.room} viewerId={data.viewer.id} now={now} busy={busy} onCheer={cheer} />}
          {room && room.ownerId !== null && (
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
            commonRooms={rooms.filter((r) => r.hall).map((r) => r.id)}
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

      {demo.room && person && (
        <PersonModal
          key={person.id}
          room={demo.room}
          person={person}
          status={statuses.get(person.id) ?? null}
          viewerId={data.viewer.id}
          now={now}
          busy={busy}
          onRun={run}
          onCheer={cheer}
          onPrivacy={() => {
            setPerson(null);
            setModal({ kind: "privacy" });
          }}
          onClose={() => setPerson(null)}
        />
      )}
      {face && (
        <FaceModal
          key={face.id}
          face={face}
          here={common?.name ?? commonName}
          mate={lobby.mates?.some((m) => m.id === face.id) ?? false}
          viewerId={data.viewer.id}
          now={now}
          busy={busy}
          onRun={run}
          onPrivacy={() => {
            setPerson(null);
            setModal({ kind: "privacy" });
          }}
          onClose={() => setPerson(null)}
        />
      )}
      <Dialog
        open={leaving !== null && leaving === room?.id}
        title={`Leave ${room?.name}?`}
        body={`Your focus timer keeps running. You\u2019ll move to ${commonName}, so it still counts for your streak.`}
        cancelLabel="Stay"
        confirmLabel="Leave room"
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          setLeaving(null);
          void run(roomStore.leave);
        }}
      />
      <RoomModals open={modal} room={room} busy={busy} onOpen={setModal} onRun={run} onJoin={join} onCreated={toTop} viewer={data.viewer} now={now} lobby={lobby.rooms} mates={lobby.mates ?? []} />
    </main>
  );
}
