"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AddSubjectModal } from "@/components/syllabus/AddSubjectModal";
import { Button, Dialog, Icon, Select } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { serverClock } from "@/lib/study-loop/clock";
import { localTime, shortTime, timeToMinutes, weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import type { SlotInput } from "@/lib/study-loop/server/plan-actions";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import { DEFAULT_SLOT_MINUTES } from "@/lib/study-loop/timer";
import { nextFreeStart, type PlanItem } from "@/lib/study-loop/today";
import { topicOptions } from "./FocusSetup";
import { StartTime } from "./StartTime";

/** "Today", "Tomorrow" or "Tue 22", for the day picker. */
export function dayLabel(date: ISODate, index: number): string {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return `${weekdayShort(date)} ${Number(date.slice(8))}`;
}

/** The subject list's last choices: a slot without a subject, and the form for a new one. */
const OTHER = "other";
const NEW_SUBJECT = "new";
/** Lengths offered as one tap. Anything else is typed. */
const LENGTHS = [25, 50, 90];

/** The time `minutes` after "HH:MM", as "5:50 PM". */
function endTime(start: string, minutes: number): string {
  const m = (timeToMinutes(start) + minutes) % (24 * 60);
  return shortTime(`${Math.floor(m / 60)}:${m % 60}`);
}

/**
 * Adds a plan slot, or edits `item`. Picking a subject is all a new slot needs: the length starts at 50 minutes and
 * the time at the day's next free one, both a tap away from changing. Without a name of its own a slot is called
 * after its topic or subject.
 */
export function SlotForm({
  item,
  date,
  days,
  slotsOn,
  timeZone,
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
  /** The slots already on a day. `now` is the current time, "HH:MM". */
  slotsOn: (day: ISODate, now: string) => PlanItem[];
  timeZone: string;
  choices: FocusChoice[];
  /** The timer is running this slot, so it can't be moved or deleted. A mandatory slot can't either on its day. */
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
  const [subjectId, setSubjectId] = useState(item?.subjectId ?? "");
  const [topicId, setTopicId] = useState(item?.topicId ?? "");
  const [planDate, setPlanDate] = useState(date);
  /** The time as the student set it. Until then a new slot follows the day's next free time. */
  const [ownTime, setOwnTime] = useState<string | null>(item?.startTime?.slice(0, 5) ?? null);
  const [now] = useState(() => localTime(new Date(serverClock.now()), timeZone));
  const [timeOpen, setTimeOpen] = useState(false);
  const [minutes, setMinutes] = useState(item ? (item.durationMinutes ? String(item.durationMinutes) : "") : "50");
  const [customLength, setCustomLength] = useState(!LENGTHS.includes(Number(minutes)));
  const [mandatory, setMandatory] = useState(item?.mandatory ?? false);
  /** Asking whether to make the slot mandatory. */
  const [asking, setAsking] = useState(false);
  /** Saved as mandatory, and its day has come, so it stays that way. */
  const locked = !!item?.mandatory && date <= days[0];
  /** The shortest a locked slot can be: what it was saved as. */
  const shortest = locked ? (item?.durationMinutes ?? DEFAULT_SLOT_MINUTES) : 1;
  const repeats = item?.repeatsDaily ?? false;
  const [repeatDaily, setRepeatDaily] = useState(repeats);
  /** Asking whether to stop repeating a slot that does. */
  const [askingStop, setAskingStop] = useState(false);
  const [addingSubject, setAddingSubject] = useState(false);
  const subject = choices.find((c) => c.id === subjectId);
  const topic = subject?.topics.find((t) => t.id === topicId);
  const fallbackTitle = kind === "break" ? "Break" : (topic?.name.split(" \u00b7 ").pop() ?? subject?.name ?? "");
  /** Something without a subject, which is known by its name alone. */
  const [other, setOther] = useState(item ? !item.subjectId : !choices.length);
  /** The slot has a name of its own instead of its topic's or subject's. */
  const [named, setNamed] = useState(!!item && item.title !== fallbackTitle);
  const [title, setTitle] = useState(named ? (item?.title ?? "") : "");
  /** Add was pressed with nothing to study picked. */
  const [nothingPicked, setNothingPicked] = useState(false);
  const showName = other || named;

  const length = Math.round(Number(minutes)) || 0;
  const startTime = ownTime ?? nextFreeStart(slotsOn(planDate, now), length || DEFAULT_SLOT_MINUTES, planDate === days[0] ? timeToMinutes(now) : null) ?? "";
  // With no time to suggest there is nothing to fold away.
  const showTime = timeOpen || !startTime;

  const details = {
    kind,
    title: (showName && title.trim()) || fallbackTitle,
    note: item?.note ?? undefined,
    planDate,
    durationMinutes: minutes ? Math.round(Number(minutes)) : null,
    subjectId: kind === "break" ? null : subjectId || null,
    topicId: kind === "break" ? null : topicId || null,
    mandatory: kind !== "break" && mandatory,
    repeatDaily,
  };
  /** Whether there is something to study; if not, says so by the subjects. */
  const hasWhat = () => {
    if (details.title) return true;
    setNothingPicked(true);
    form.current?.querySelector<HTMLElement>("[role=combobox]")?.focus();
    return false;
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!hasWhat()) return;
    onSave({ ...details, startTime });
  };
  const startNow = () => {
    // Everything but the start time still has to be filled in, since the clock supplies that.
    const fields = [...(form.current?.querySelectorAll<HTMLInputElement>("input") ?? [])];
    const wrong = fields.find((f) => !f.closest(".st-time") && !f.checkValidity());
    if (wrong) wrong.reportValidity();
    else if (hasWhat()) onStartNow?.(details);
  };

  const pickSubject = (id: string) => {
    setSubjectId(id);
    setTopicId("");
    setOther(false);
    setNothingPicked(false);
  };
  const pickOther = () => {
    setSubjectId("");
    setTopicId("");
    setOther(true);
    setNothingPicked(false);
  };

  const onToday = planDate === days[0];

  return (
    <>
      <form ref={form} className="st-plan-form" onSubmit={submit} aria-label={item ? "Edit slot" : "Add a slot"}>
        {kind !== "break" && (
          <Question label="What will you study?">
            <div className="st-plan-row">
              <Select
                aria-label="Subject"
                placeholder="Choose a subject"
                value={other ? OTHER : subjectId}
                options={[
                  ...choices.map((c) => ({ value: c.id, label: c.name })),
                  { value: OTHER, label: "Something else" },
                  { value: NEW_SUBJECT, label: "Add subject", icon: "plus" },
                ]}
                onChange={(v) => (v === NEW_SUBJECT ? setAddingSubject(true) : v === OTHER ? pickOther() : pickSubject(v))}
              />
              {!!subject?.topics.length && (
                <Select aria-label="Topic" value={topicId} options={topicOptions(subject, "Any topic")} onChange={setTopicId} />
              )}
            </div>
            {nothingPicked && (
              <p role="alert" className="st-plan-error">
                Pick a subject first, or choose Something else.
              </p>
            )}
          </Question>
        )}

        {showName || kind === "break" ? (
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-title`}>
              Name
            </label>
            <input
              id={`${id}-title`}
              className="sb-input"
              value={title}
              maxLength={200}
              required={!fallbackTitle}
              placeholder={fallbackTitle || "Like Mock test or Reading"}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        ) : null}

        <Question label="For how long?">
          <div className="st-picks">
            {LENGTHS.map((m) => (
              <Pick
                key={m}
                on={!customLength && length === m}
                disabled={running || m < shortest}
                onPick={() => {
                  setMinutes(String(m));
                  setCustomLength(false);
                }}
              >
                {formatMinutes(m)}
              </Pick>
            ))}
            {customLength ? (
              <label className="st-pick st-pick-length">
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="Length in minutes"
                  min={shortest}
                  max={720}
                  required
                  disabled={running}
                  value={minutes}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setMinutes(e.target.value)}
                />
                <span aria-hidden="true">min</span>
              </label>
            ) : (
              <Pick
                on={false}
                disabled={running}
                onPick={() => {
                  setCustomLength(true);
                  requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>(".st-pick-length input")?.focus());
                }}
              >
                Custom
              </Pick>
            )}
          </div>
          {running ? (
            <span className="sb-hint">The timer is running this length.</span>
          ) : (
            locked && <span className="sb-hint">Mandatory, so {shortest} minutes or longer.</span>
          )}
        </Question>

        <div className="st-when">
          <Icon name="clock" size={20} />
          <span className="st-when-text">
            <strong>
              {dayLabel(planDate, days.indexOf(planDate))}
              {startTime && `, ${shortTime(startTime)}${length ? ` to ${endTime(startTime, length)}` : ""}`}
            </strong>
            {ownTime === null && <span>{startTime ? "Your next free time" : "Pick a start time"}</span>}
          </span>
          {startTime && (
            <Button size="sm" variant="ghost" aria-expanded={timeOpen} onClick={() => setTimeOpen((o) => !o)}>
              {timeOpen ? "Close" : "Change"}
            </Button>
          )}
        </div>
        {showTime && (
          <div className="st-plan-row">
            <div className="sb-field">
              <label className="sb-label" htmlFor={`${id}-day`}>
                Day
              </label>
              <Select
                id={`${id}-day`}
                value={planDate}
                disabled={running || locked}
                options={days.map((d, i) => ({ value: d, label: dayLabel(d, i) }))}
                onChange={setPlanDate}
              />
            </div>
            <StartTime value={startTime} onChange={(t) => {
              setOwnTime(t);
              setTimeOpen(true);
            }} />
          </div>
        )}

        <div className="st-extras">
          <div className="st-picks" role="group" aria-label="Options">
            {kind !== "break" && (
              <Pick
                on={mandatory}
                disabled={locked}
                onPick={() => (mandatory ? setMandatory(false) : setAsking(true))}
              >
                <Icon name={locked ? "lock" : "flame"} size={16} />
                Mandatory
              </Pick>
            )}
            <Pick on={repeatDaily} onPick={() => (repeats && repeatDaily ? setAskingStop(true) : setRepeatDaily(!repeatDaily))}>
              <Icon name="repeat" size={16} />
              Repeat daily
            </Pick>
            {kind !== "break" && subject && !named && (
              <Pick quiet on={null} onPick={() => setNamed(true)}>
                Rename
              </Pick>
            )}
          </div>
          {mandatory && (
            <p className="st-extras-note">
              Your streak counts {onToday ? "today" : "this day"} only if you finish this slot&rsquo;s full time.
              {locked ? " It\u2019s locked for today, so it can\u2019t be deleted or moved to another day." : !onToday && " It locks when its day comes."}
            </p>
          )}
          {repeatDaily && (
            <p className="st-extras-note">
              {repeats ? "It\u2019s on every day after this one, and changes you save here apply to those days, too." : `It will be on every day after ${onToday ? "today" : "this one"}, too.`}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="st-plan-error">
            {error}
          </p>
        )}
        <div className="st-plan-actions sb-sheet-actions">
          <Button type="submit" className="sb-sheet-main" disabled={busy}>
            {item ? "Save" : "Add slot"}
          </Button>
          {onStartNow && onToday && (
            <Button variant="soft" icon="play" disabled={busy} onClick={startNow} title="Starts the timer and saves the current time as the start">
              Start now
            </Button>
          )}
          {item && (
            <Button variant="ghost" className="sb-sheet-cancel" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {onDelete && !running && !locked && (
            <span className="st-plan-delete">
              <Button variant="danger" disabled={busy} onClick={onDelete}>
                Delete
              </Button>
            </span>
          )}
        </div>
      </form>
      <AddSubjectModal
        open={addingSubject}
        onClose={() => setAddingSubject(false)}
        onAdded={(newId) => {
          pickSubject(newId);
          setAddingSubject(false);
        }}
      />
      {/* Outside the modal, whose opening animation would otherwise hold the dialog inside its box. */}
      {asking &&
        createPortal(
          <Dialog
            open
            title="Make this slot mandatory?"
            body={`Your streak will count this day only if you finish this slot\u2019s full time, even if you reach your goal. ${onToday ? "Once saved, it\u2019s locked for today" : "When that day comes, it\u2019s locked"}: you can\u2019t undo this, delete the slot or move it to another day.`}
            cancelLabel="Keep it optional"
            confirmLabel="Make mandatory"
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setMandatory(true);
              setAsking(false);
            }}
          />,
          document.body,
        )}
      {askingStop &&
        createPortal(
          <Dialog
            open
            title="Stop repeating this slot?"
            body={`Once you save, the ones you haven\u2019t done after ${planDate === days[0] ? "today" : "this day"} are deleted${mandatory ? ", mandatory or not" : ""}. This one stays.`}
            cancelLabel="Keep repeating"
            confirmLabel="Stop repeating"
            tone="danger"
            onCancel={() => setAskingStop(false)}
            onConfirm={() => {
              setRepeatDaily(false);
              setAskingStop(false);
            }}
          />,
          document.body,
        )}
    </>
  );
}

/** One question of the form, with its answers under it. */
function Question({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="st-question" role="group" aria-labelledby={id}>
      <span className="st-question-label" id={id}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** An answer to tap. `on` is null for one that does something instead of being chosen. */
function Pick({
  on,
  quiet,
  disabled,
  onPick,
  children,
}: {
  on: boolean | null;
  quiet?: boolean;
  disabled?: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cx("st-pick", quiet && "is-quiet")}
      aria-pressed={on ?? undefined}
      disabled={disabled}
      onClick={onPick}
    >
      {children}
    </button>
  );
}
