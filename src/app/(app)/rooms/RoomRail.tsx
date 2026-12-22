"use client";

import { useId, useState, type FormEvent } from "react";
import { Icon, Select } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import type { TimerAction } from "@/lib/rooms/api";
import { canRunTimer } from "@/lib/rooms/seats";
import type { RoomClock } from "@/lib/rooms/timer";
import { ROOM_LIMITS, type RoomMember, type StudyRoom } from "@/lib/rooms/types";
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
            <span>Quiet company: names and desk notes only</span>
          </li>
          <li>
            <Icon name="timer" size={14} className="rm-brand" />
            <span>One timer for the whole room</span>
          </li>
          <li>
            <Icon name="coffee" size={14} className="rm-brand" />
            <span>Rest when the room does</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
