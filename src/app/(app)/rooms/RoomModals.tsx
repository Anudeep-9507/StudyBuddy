"use client";

import { useId, useState, type FormEvent } from "react";
import { PrivacyModal } from "@/components/rooms/PrivacyModal";
import { Button, Dialog, Icon, Input, Modal, Select } from "@/components/ui";
import { cx } from "@/lib/cx";
import { roomStore } from "@/lib/rooms/store";
import { inviteCodeFrom, ROOM_LIMITS, roomProblem, type OpenedInvite, type RoomListing, type RoomPrivacy, type RoomSettings, type StudyRoom } from "@/lib/rooms/types";
import { HostTools } from "./HostTools";
import { InviteModal } from "./InviteModal";

export type OpenModal = { kind: "create" | "settings" | "invite" | "close" | "host" | "privacy" } | { kind: "code"; code: string } | { kind: "invited"; invite: OpenedInvite } | null;

/** The rooms screen's forms and questions. */
export function RoomModals({
  open,
  room,
  busy,
  viewer,
  now,
  lobby,
  onOpen,
  onRun,
  onJoin,
  onCreated,
}: {
  open: OpenModal;
  room: StudyRoom | null;
  busy: boolean;
  viewer: { id: string; name: string; avatarUrl?: string };
  now: number | null;
  /** The directory, new each time the lobby is read. */
  lobby: RoomListing[] | null;
  onOpen: (next: OpenModal) => void;
  onRun: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  onJoin: (to: { code: string }, done?: string) => Promise<boolean>;
  onCreated: () => void;
}) {
  const close = () => onOpen(null);
  /** Only the host's own room is changed or closed from here, also when they lost it while the form was open. */
  const hosted = room?.ownerId === viewer.id ? room : null;
  return (
    <>
      <Modal open={open?.kind === "create"} title="Create a room" size="sm" onClose={close}>
        <RoomForm busy={busy} submit="Create room" onCancel={close} onSave={async (s) => (await onRun(() => roomStore.create(s))) && (close(), onCreated())} />
      </Modal>

      <Modal open={open?.kind === "settings" && hosted !== null} title="Room settings" size="sm" onClose={close}>
        {hosted && (
          <RoomForm
            key={hosted.id}
            room={hosted}
            busy={busy}
            submit="Save changes"
            onCancel={close}
            onDelete={() => onOpen({ kind: "close" })}
            onSave={async (s) => (await onRun(() => roomStore.change(s), "Room updated.")) && close()}
          />
        )}
      </Modal>

      <Modal
        open={open?.kind === "invite" && !!room?.inviteCode}
        title="Invite someone"
        description={room?.privacy === "private" ? "This room is private. Only people with the code can join." : "Send the link, or let them find the room in the list."}
        size="sm"
        onClose={close}
      >
        {room?.inviteCode && <Invite code={room.inviteCode} />}
      </Modal>

      <Modal open={open?.kind === "host" && hosted?.rules !== undefined} title="Host tools" description="Who gets in, and what everyone here can do." size="sm" onClose={close}>
        {hosted?.rules && <HostTools key={hosted.id} room={hosted} rules={hosted.rules} busy={busy} onRun={onRun} />}
      </Modal>

      <PrivacyModal open={open?.kind === "privacy"} onClose={close} />

      <Modal open={open?.kind === "code"} title="Join with a code" description="Paste the code or the link you were sent." size="sm" onClose={close}>
        {open?.kind === "code" && <CodeForm code={open.code} busy={busy} onCancel={close} onJoin={async (code) => (await onJoin({ code })) && close()} />}
      </Modal>

      {open?.kind === "invited" && (
        <InviteModal
          opened={open.invite}
          viewer={viewer}
          current={room}
          now={now}
          lobby={lobby}
          busy={busy}
          onAccept={async (name) => (await onJoin({ code: open.invite.code }, name ? `You\u2019re in. Welcome to ${name}.` : "You\u2019re in.")) && close()}
          onCode={() => onOpen({ kind: "code", code: "" })}
          onClose={close}
        />
      )}

      <Dialog
        open={open?.kind === "close" && hosted !== null}
        title={`Close ${room?.name}?`}
        body={room && room.members.length > 1 ? "Everyone in it loses their seat, and the room is deleted." : "The room is deleted."}
        cancelLabel="Keep room"
        confirmLabel="Close room"
        tone="danger"
        onCancel={() => onOpen({ kind: "settings" })}
        onConfirm={() => {
          close();
          void onRun(roomStore.close, "Room closed.");
        }}
      />
    </>
  );
}

const RHYTHMS = [
  [25, 5],
  [50, 10],
  [90, 20],
] as const;
const { capacity } = ROOM_LIMITS;
const SEATS = Array.from({ length: capacity.max - capacity.min + 1 }, (_, i) => ({ value: String(i + capacity.min), label: `${i + capacity.min} seats` }));

function RoomForm({
  room,
  busy,
  submit,
  onSave,
  onCancel,
  onDelete,
}: {
  room?: StudyRoom;
  busy: boolean;
  submit: string;
  onSave: (settings: RoomSettings) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(room?.name ?? "");
  const [privacy, setPrivacy] = useState<RoomPrivacy>(room?.privacy ?? "public");
  const [seats, setSeats] = useState(String(room?.capacity ?? 8));
  const [focus, setFocus] = useState(String(room?.timer.focusMinutes ?? 50));
  const [rest, setRest] = useState(String(room?.timer.breakMinutes ?? 10));
  const [problem, setProblem] = useState<string | null>(null);
  const newLengths = room && room.timer.startedAt && (Number(focus) !== room.timer.focusMinutes || Number(rest) !== room.timer.breakMinutes);

  function save(e: FormEvent) {
    e.preventDefault();
    const settings = { name: name.trim(), privacy, capacity: Number(seats), focusMinutes: Number(focus), breakMinutes: Number(rest) };
    const wrong = roomProblem(settings);
    setProblem(wrong);
    if (!wrong) onSave(settings);
  }

  return (
    <form className="rm-form" onSubmit={save} noValidate>
      <Input label="Name" value={name} maxLength={ROOM_LIMITS.name} placeholder="Evening physics" onChange={(e) => setName(e.target.value)} />
      <fieldset className="rm-choice">
        <legend className="sb-label">Who can join</legend>
        <div className="rm-choice-row">
          <Choice on={privacy === "public"} onPick={() => setPrivacy("public")}>
            <Icon name="globe" size={14} /> Public
          </Choice>
          <Choice on={privacy === "private"} onPick={() => setPrivacy("private")}>
            <Icon name="lock" size={14} /> Private
          </Choice>
        </div>
        <p className="sb-hint">{privacy === "public" ? "Anyone on StudyBuddy can find it and join." : "Hidden from the list. People join with your code."} Once it has been empty for a day, it is deleted.</p>
      </fieldset>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-seats`}>
          Seats
        </label>
        <Select id={`${id}-seats`} value={seats} options={SEATS} onChange={setSeats} />
      </div>
      <fieldset className="rm-choice">
        <legend className="sb-label">Focus and break</legend>
        <div className="rm-choice-row">
          {RHYTHMS.map(([f, b]) => (
            <Choice
              key={f}
              on={focus === String(f) && rest === String(b)}
              onPick={() => {
                setFocus(String(f));
                setRest(String(b));
              }}
            >
              {f} / {b}
            </Choice>
          ))}
        </div>
        <div className="rm-pair">
          <Input label="Focus minutes" type="number" inputMode="numeric" min={ROOM_LIMITS.focus.min} max={ROOM_LIMITS.focus.max} value={focus} onChange={(e) => setFocus(e.target.value)} />
          <Input label="Break minutes" type="number" inputMode="numeric" min={ROOM_LIMITS.break.min} max={ROOM_LIMITS.break.max} value={rest} onChange={(e) => setRest(e.target.value)} />
        </div>
        {newLengths && <p className="sb-hint">New lengths stop the timer, and you start it again.</p>}
      </fieldset>
      {problem && (
        <p role="alert" className="rm-error">
          {problem}
        </p>
      )}
      <div className="rm-form-actions sb-sheet-actions">
        <Button type="submit" className="sb-sheet-main" disabled={busy}>
          {submit}
        </Button>
        <Button variant="ghost" className="sb-sheet-cancel" onClick={onCancel}>
          Cancel
        </Button>
        {onDelete && (
          <Button variant="danger" className="rm-form-end" onClick={onDelete}>
            Close room
          </Button>
        )}
      </div>
    </form>
  );
}

function Choice({ on, onPick, children }: { on: boolean; onPick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={cx("st-btn st-btn-h9", on ? "st-btn-primary" : "st-btn-quiet")} aria-pressed={on} onClick={onPick}>
      {children}
    </button>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState<"link" | "code" | "failed" | null>(null);
  async function copy(what: "link" | "code") {
    try {
      await navigator.clipboard.writeText(what === "code" ? code : `${window.location.origin}/rooms?invite=${code}`);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="rm-form">
      <p className="rm-code">{code}</p>
      <div className="rm-form-actions sb-sheet-actions">
        <Button data-autofocus className="sb-sheet-main" onClick={() => void copy("link")}>
          {copied === "link" ? "Link copied" : "Copy link"}
        </Button>
        <Button variant="soft" className="sb-sheet-main" onClick={() => void copy("code")}>
          {copied === "code" ? "Code copied" : "Copy code"}
        </Button>
      </div>
      {copied === "failed" && (
        <p role="alert" className="rm-error">
          Your browser didn{"\u2019"}t allow copying. Select the code above instead.
        </p>
      )}
    </div>
  );
}

function CodeForm({ code, busy, onJoin, onCancel }: { code: string; busy: boolean; onJoin: (code: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(code);
  const clean = inviteCodeFrom(text);
  return (
    <form
      className="rm-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean) onJoin(clean);
      }}
    >
      <Input label="Invite code" value={text} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      <div className="rm-form-actions sb-sheet-actions">
        <Button type="submit" className="sb-sheet-main" disabled={busy || !clean}>
          Join room
        </Button>
        <Button variant="ghost" className="sb-sheet-cancel" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
