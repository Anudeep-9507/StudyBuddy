"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button, Select } from "@/components/ui";
import { weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import type { SlotInput } from "@/lib/study-loop/server/plan-actions";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import type { PlanItem } from "@/lib/study-loop/today";
import { topicOptions } from "./FocusSetup";
import { StartTime } from "./StartTime";

/** "Today", "Tomorrow" or "Tue 22", for the day picker. */
export function dayLabel(date: ISODate, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return `${weekdayShort(date)} ${Number(date.slice(8))}`;
}

/** Adds a plan slot, or edits `item`. A blank title takes the name of the topic or subject. */
export function SlotForm({
  item,
  date,
  days,
  choices,
  running,
  busy,
  error,
  onSave,
  onStartNow,
  onDelete,
  onCancel,
}: {
  item?: PlanItem;
  date: ISODate;
  /** The days a slot can go on, starting today. */
  days: ISODate[];
  choices: FocusChoice[];
  /** The timer is running this slot, so it can't be moved or deleted. */
  running: boolean;
  busy: boolean;
  error: string | null;
  onSave: (input: SlotInput) => void;
  /** Saves the slot with the current time as its start and runs the timer. Not given while a timer is running. */
  onStartNow?: (input: Omit<SlotInput, "startTime">) => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  // New slots are study slots; one saved earlier as a task or a break stays what it was.
  const kind: SlotInput["kind"] = !item || item.kind === "revision" ? "session" : item.kind;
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

  const details = {
    kind,
    title: title.trim() || fallbackTitle,
    note: item?.note ?? undefined,
    planDate,
    durationMinutes: minutes ? Math.round(Number(minutes)) : null,
    subjectId: kind === "break" ? null : subjectId || null,
    topicId: kind === "break" ? null : topicId || null,
    mandatory: kind !== "break" && mandatory,
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...details, startTime });
  };
  const startNow = () => {
    // Everything but the start time still has to be filled in, since the clock supplies that.
    const fields = [...(form.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    const wrong = fields.find((f) => !f.closest(".st-time") && !f.checkValidity());
    if (wrong) wrong.reportValidity();
    else onStartNow?.(details);
  };

  return (
    <form ref={form} className="st-plan-form" onSubmit={submit} aria-label={item ? "Edit slot" : "Add a slot"}>
      {kind !== "break" && (
        <div className="st-plan-row">
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-subject`}>
              Subject
            </label>
            <Select
              id={`${id}-subject`}
              value={subjectId}
              options={[{ value: "", label: choices.length ? "No subject" : "No subjects yet" }, ...choices.map((c) => ({ value: c.id, label: c.name }))]}
              onChange={(v) => {
                setSubjectId(v);
                setTopicId("");
              }}
            />
          </div>
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-topic`}>
              Topic
            </label>
            <Select
              id={`${id}-topic`}
              value={topicId}
              disabled={!subject?.topics.length}
              options={topicOptions(subject, !!subject && !subject.topics.length ? "No topics in this subject" : "No topic")}
              onChange={setTopicId}
            />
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
          <Select
            id={`${id}-day`}
            value={planDate}
            disabled={running}
            options={days.map((d, i) => ({ value: d, label: dayLabel(d, i) }))}
            onChange={setPlanDate}
          />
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
            <span className="st-mandatory-note">Your streak counts this day only if you finish this slot.</span>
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
          {item ? "Save" : "Add slot"}
        </Button>
        {onStartNow && planDate === days[0] && (
          <Button size="sm" variant="soft" icon="play" disabled={busy} onClick={startNow} title="Starts the timer and saves the current time as the start">
            Start now
          </Button>
        )}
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
