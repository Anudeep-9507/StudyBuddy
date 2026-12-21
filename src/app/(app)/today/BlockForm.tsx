"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui";
import { weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import type { BlockInput } from "@/lib/study-loop/server/planner-actions";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import type { PlanItem } from "@/lib/study-loop/today";
import { StartTime } from "./StartTime";

const KINDS = [
  ["session", "Study"],
  ["task", "Task"],
  ["break", "Break"],
] as const;

/** "Today", "Tomorrow" or "Tue 22", for the day picker. */
export function dayLabel(date: ISODate, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return `${weekdayShort(date)} ${Number(date.slice(8))}`;
}

/** Adds a plan block, or edits `item`. A blank title takes the name of the topic or subject. */
export function BlockForm({
  item,
  date,
  days,
  choices,
  running,
  busy,
  error,
  onSave,
  onDelete,
  onCancel,
}: {
  item?: PlanItem;
  date: ISODate;
  /** The days a block can go on, starting today. */
  days: ISODate[];
  choices: FocusChoice[];
  /** The timer is running this block, so it can't be moved or deleted. */
  running: boolean;
  busy: boolean;
  error: string | null;
  onSave: (input: BlockInput) => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<BlockInput["kind"]>(!item || item.kind === "revision" ? "session" : item.kind);
  const [title, setTitle] = useState(item?.title ?? "");
  const [subjectId, setSubjectId] = useState(item?.subjectId ?? "");
  const [topicId, setTopicId] = useState(item?.topicId ?? "");
  const [planDate, setPlanDate] = useState(date);
  const [startTime, setStartTime] = useState(item?.startTime?.slice(0, 5) ?? "");
  const [minutes, setMinutes] = useState(item ? (item.durationMinutes ? String(item.durationMinutes) : "") : "50");
  const [mandatory, setMandatory] = useState(item?.mandatory ?? false);
  const subject = choices.find((c) => c.id === subjectId);
  const topic = subject?.topics.find((t) => t.id === topicId);
  const fallbackTitle = kind === "break" ? "Break" : (topic?.name.split(" \u00b7 ").pop() ?? subject?.name ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      kind,
      title: title.trim() || fallbackTitle,
      note: item?.note ?? undefined,
      planDate,
      startTime: startTime || null,
      durationMinutes: minutes ? Math.round(Number(minutes)) : null,
      subjectId: kind === "break" ? null : subjectId || null,
      topicId: kind === "break" ? null : topicId || null,
      mandatory: kind !== "break" && mandatory,
    });
  };

  return (
    <form className="st-plan-form" onSubmit={submit} aria-label={item ? "Edit block" : "Add a block"}>
      <div className="st-plan-kinds" role="group" aria-label="Type of block">
        {KINDS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={kind === k ? "st-btn st-btn-h8 st-btn-primary" : "st-btn st-btn-h8 st-btn-quiet"}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {kind !== "break" && (
        <div className="st-plan-row">
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-subject`}>
              Subject
            </label>
            <select
              id={`${id}-subject`}
              className="sb-input"
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId("");
              }}
            >
              <option value="">No subject</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-topic`}>
              Topic
            </label>
            <select
              id={`${id}-topic`}
              className="sb-input"
              value={topicId}
              disabled={!subject?.topics.length}
              onChange={(e) => setTopicId(e.target.value)}
            >
              <option value="">No topic</option>
              {subject?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-title`}>
          Title
        </label>
        <input
          id={`${id}-title`}
          className="sb-input"
          value={title}
          maxLength={200}
          required={!fallbackTitle}
          placeholder={fallbackTitle || "What will you work on?"}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="st-plan-row">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-day`}>
            Day
          </label>
          <select id={`${id}-day`} className="sb-input" value={planDate} disabled={running} onChange={(e) => setPlanDate(e.target.value)}>
            {days.map((d, i) => (
              <option key={d} value={d}>
                {dayLabel(d, i)}
              </option>
            ))}
          </select>
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-length`}>
            Length (minutes)
          </label>
          <input
            id={`${id}-length`}
            className="sb-input"
            type="number"
            inputMode="numeric"
            min={1}
            max={720}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </div>
      </div>
      <StartTime value={startTime} onChange={setStartTime} />

      {kind !== "break" && (
        <label className="st-mandatory">
          <input type="checkbox" className="sb-check" checked={mandatory} onChange={(e) => setMandatory(e.target.checked)} />
          <span>
            <span className="st-mandatory-title">Mandatory (optional)</span>
            <span className="st-mandatory-note">Your streak counts this day only if you finish this block.</span>
          </span>
        </label>
      )}

      {error && (
        <p role="alert" className="st-plan-error">
          {error}
        </p>
      )}
      <div className="st-plan-actions">
        <Button type="submit" size="sm" disabled={busy}>
          {item ? "Save" : "Add block"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        {onDelete && !running && (
          <span className="st-plan-delete">
            <Button size="sm" variant="danger" disabled={busy} onClick={onDelete}>
              Delete
            </Button>
          </span>
        )}
      </div>
    </form>
  );
}
