"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Icon, Select } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import type { TimerAction } from "@/lib/rooms/api";
import { canRunTimer } from "@/lib/rooms/seats";
import { CHEERS, SPRINT_MINUTES, sprintNames, sprintNow } from "@/lib/rooms/lively";
import type { RoomClock } from "@/lib/rooms/timer";
import { ROOM_LIMITS, type Cheer, type RoomMember, type StudyRoom } from "@/lib/rooms/types";
import { useSharedFocus } from "@/lib/study-loop/focus-store";

/** The timer everyone in the room shares. */
export function TimerCard({
  room,
  clock,
  viewerId,
  busy,
  onAction,
}: {
  room: StudyRoom;
  clock: RoomClock | null;
  viewerId: string;
  busy: boolean;
  onAction: (action: TimerAction) => void;
}) {
  const { focusMinutes, breakMinutes } = room.timer;
  const state = clock?.state ?? "idle";
  const onBreak = clock?.phase === "break";
  const button = (action: TimerAction, icon: "play" | "pause" | "skip" | "restart", label: string, quiet = false) => (
    <button type="button" className={cx("rm-timer-btn", quiet && "is-quiet")} disabled={busy || !clock} onClick={() => onAction(action)}>
      <Icon name={icon} size={16} />
      <span>{label}</span>
    </button>
  );
  return (
    <section className="rm-timer" aria-label="Room timer">
      <div className="rm-row">
        <h2 className="rm-timer-kicker">Room timer</h2>
        <span className="rm-phase" role="status">
          {state === "idle" ? "Not started" : state === "paused" ? "Paused" : onBreak ? "Break" : "Focus"}
        </span>
      </div>
      <div className="rm-timer-read">
        <div className="rm-digits" role="timer" aria-live="off">
          {formatClock(clock?.left ?? focusMinutes * 60)}
        </div>
        <p className="rm-rhythm">
          {focusMinutes} min focus, {breakMinutes} min break
          {state !== "idle" && ` \u00b7 Round ${clock?.round}`}
        </p>
      </div>
      <div className="rm-track" role="progressbar" aria-valuenow={Math.round(clock?.progress ?? 0)} aria-valuemin={0} aria-valuemax={100} aria-label={onBreak ? "Break progress" : "Focus progress"}>
        <div className={cx("rm-track-fill", onBreak && "is-break")} style={{ width: `${clock?.progress ?? 0}%` }} />
      </div>
      {!canRunTimer(room, viewerId) ? (
        <p className="rm-rhythm">{room.members.find((m) => m.id === room.ownerId)?.name ?? "The host"} runs the timer in this room.</p>
      ) : state === "idle" ? (
        button("start", "play", "Start focus")
      ) : (
        <div className="rm-timer-actions">
          {state === "paused" ? button("resume", "play", "Resume") : button("pause", "pause", "Pause")}
          {state === "paused" ? button("reset", "restart", "Start over", true) : button("skip", "skip", onBreak ? "Skip break" : "Take break", true)}
        </div>
      )}
    </section>
  );
}

/** In the common room everyone runs their own timer. A sprint gets them going at the same time. */
export function HallCard({ room, viewerId, now, busy, onStart, onJoin }: { room: StudyRoom; viewerId: string; now: number | null; busy: boolean; onStart: (minutes: number) => void; onJoin: (id: string) => void }) {
  const focusing = useSharedFocus() !== null;
  const timer = (
    <Link href="/today" className="rm-note-btn">
      {focusing ? "See your timer" : "Start focusing"}
    </Link>
  );
  const at = room.sprint && now !== null ? sprintNow(room.sprint, viewerId, now) : null;
  if (!room.events)
    return (
      <section className="rm-card">
        <h2 className="rm-card-title">Everyone runs their own timer</h2>
        {timer}
      </section>
    );
  if (room.sprint && at && at.state !== "done") {
    const { sprint } = room;
    return (
      <section className="rm-timer" aria-label="Sprint">
        <div className="rm-row">
          <h2 className="rm-timer-kicker">{sprint.minutes} min sprint</h2>
          <span className="rm-phase" role="status">
            {at.state === "soon" ? "Starts soon" : "Under way"}
          </span>
        </div>
        <div className="rm-timer-read">
          <div className="rm-digits" role="timer" aria-live="off">
            {formatClock(at.left)}
          </div>
          <p className="rm-rhythm">
            {sprintNames(sprint.people, viewerId)} {sprint.people.length === 1 && !at.joined ? "is" : "are"} in
          </p>
        </div>
        <div className="rm-track" role="progressbar" aria-label="Sprint progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at.progress)}>
          <div className="rm-track-fill" style={{ width: `${at.progress}%` }} />
        </div>
        {at.canJoin ? (
          <button type="button" className="rm-timer-btn" disabled={busy} onClick={() => onJoin(sprint.id)}>
            <Icon name="flag" size={16} />
            <span>I{"\u2019"}m in</span>
          </button>
        ) : at.joined && !focusing ? (
          <Link href="/today" className="rm-timer-btn">
            <Icon name="play" size={16} />
            <span>Start your timer</span>
          </Link>
        ) : (
          <p className="rm-rhythm">{at.joined ? "Focus for most of it and you\u2019ve made it." : "This one is under way. Join the next."}</p>
        )}
      </section>
    );
  }
  const made = room.sprint?.finished ? room.sprint.people.filter((p) => p.madeIt) : null;
  return (
    <section className="rm-card">
      <h2 className="rm-card-title">Sprint together</h2>
      {made && (
        <p className="rm-sprint-done" role="status">
          <Icon name="trophy" size={16} />
          <span>
            {made.length === 0
              ? "The last sprint is over. Nobody made it this time."
              : `${sprintNames(made, viewerId)} made the last one: ${room.sprint!.minutes} min each.`}
          </span>
        </p>
      )}
      <p className="rm-rules-line">Pick a length. Whoever is in focuses for the same time, each on their own timer.</p>
      <div className="rm-sprint-row" role="group" aria-label="Start a sprint">
        {SPRINT_MINUTES.map((m) => (
          <button key={m} type="button" className="rm-note-btn" disabled={busy} aria-label={`Start a ${m} minute sprint`} onClick={() => onStart(m)}>
            {m} min
          </button>
        ))}
      </div>
      {timer}
    </section>
  );
}

/** What you're on, shown on your tile. */
export function DeskCard({
  me,
  subjects,
  busy,
  onSave,
}: {
  me: RoomMember | null;
  subjects: string[];
  busy: boolean;
  onSave: (subject: string, note: string) => Promise<boolean>;
}) {
  const id = useId();
  const focusing = useSharedFocus() !== null;
  // Null while untouched, so a change made on another device shows here.
  const [draft, setDraft] = useState<{ subject?: string; note?: string }>({});
  const subject = draft.subject ?? me?.subject ?? "";
  const note = draft.note ?? me?.note ?? "";
  const names = subject && !subjects.includes(subject) ? [subject, ...subjects] : subjects;
  const changed = subject !== (me?.subject ?? "") || note.trim() !== (me?.note ?? "");

  async function save(e: FormEvent) {
    e.preventDefault();
    if (await onSave(subject, note)) setDraft({});
  }

  return (
    <section className="rm-card">
      <div className="rm-row">
        <h2 className="rm-card-title">Your desk note</h2>
        <span className="rm-meta">Visible on tile</span>
      </div>
      <form className="rm-note" onSubmit={save}>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-s`}>
            Subject
          </label>
          <Select
            id={`${id}-s`}
            size="sm"
            value={subject}
            options={[{ value: "", label: "No subject" }, ...names.map((n) => ({ value: n, label: n }))]}
            onChange={(v) => setDraft((d) => ({ ...d, subject: v }))}
          />
          {focusing && <p className="sb-hint">While your focus timer runs, its subject shows.</p>}
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-n`}>
            Note
          </label>
          <input
            id={`${id}-n`}
            type="text"
            maxLength={ROOM_LIMITS.note}
            placeholder="What are you working on?"
            className="rm-input"
            value={note}
            onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
          />
        </div>
        <button type="submit" className="rm-note-btn" disabled={busy || !changed}>
          Update desk note
        </button>
      </form>
      <div className="rm-rules">
        <h3 className="rm-kicker">Library rules</h3>
        <ul>
          <li>
            <Icon name="users" size={14} className="rm-brand" />
            <span>No camera, no sound. You choose what others see</span>
          </li>
          <li>
            <Icon name="timer" size={14} className="rm-brand" />
            <span>One timer for the whole room</span>
          </li>
          <li>
            <Icon name="coffee" size={14} className="rm-brand" />
            <span>Rest when the room does</span>
          </li>
          <li>
            <Icon name="flame" size={14} className="rm-brand" />
            <span>Focus time here counts for your streak</span>
          </li>
        </ul>
      </div>
    </section>
  );
}

/** For everyone at once. */
const TO_ALL: Cheer[] = ["wave", "clap", "strong"];

/** Inviting friends, cheers for the whole room, when someone else is in it, and the way out. Every room but the common one can be left. */
export function RoomActions({ room, busy, onInvite, onCheer, onLeave }: { room: StudyRoom; busy: boolean; /** Missing when only the host invites. */ onInvite?: () => void; onCheer: (kind: Cheer) => void; onLeave: () => void }) {
  const cheers = room.rules?.reactions && room.members.length > 1;
  const leave = room.ownerId !== null;
  if (!cheers && !leave && !onInvite) return null;
  return (
    <div className="rm-room-actions">
      {onInvite && (
        <button type="button" className="rm-create is-invite" onClick={onInvite}>
          <Icon name="users" size={14} />
          <span>Invite friends</span>
        </button>
      )}
      {cheers && (
        <div className="rm-cheers" role="group" aria-label="Cheer everyone">
          {TO_ALL.map((kind) => (
            <button key={kind} type="button" className="rm-create" disabled={busy} aria-label={`${CHEERS[kind].label}, to everyone`} onClick={() => onCheer(kind)}>
              <Icon name={CHEERS[kind].icon} size={14} />
              <span>{CHEERS[kind].label}</span>
            </button>
          ))}
        </div>
      )}
      {leave && (
        <button type="button" className="rm-create is-leave" disabled={busy} onClick={onLeave}>
          <LogOut size={14} strokeWidth={2} aria-hidden="true" focusable="false" className="sb-icon" />
          <span>Leave room</span>
        </button>
      )}
    </div>
  );
}
