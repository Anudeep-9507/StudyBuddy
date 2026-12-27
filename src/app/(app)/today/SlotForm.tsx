"use client";

import { useAimWords } from "@/components/shell/useAimWords";
import { cap } from "@/lib/aim-words";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AddSubjectModal } from "@/components/syllabus/AddSubjectModal";
import { Button, Dialog, Icon, Select } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { localTime, shortTime, timeToMinutes, type ISODate } from "@/lib/study-loop/dates";
import { dayLabel } from "@/lib/study-loop/plan-days";
import type { SlotInput } from "@/lib/study-loop/server/plan-actions";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import { DEFAULT_SLOT_MINUTES } from "@/lib/study-loop/timer";
import { makeRoom, nextFreeStart, overlapping, type PlanItem } from "@/lib/study-loop/today";
import { topicOptions } from "./FocusSetup";
import { StartTime } from "./StartTime";

/** The subject list's last choices: a slot without a subject, and the form for a new one. */
const OTHER = "other";
const NEW_SUBJECT = "new";
/** Lengths offered as one tap. Anything else is typed. */
const LENGTHS = { study: [25, 50, 90], break: [5, 10, 15, 30] };

/** The time `minutes` after "HH:MM", as "5:50 PM". */
function endTime(start: string, minutes: number): string {
  const m = (timeToMinutes(start) + minutes) % (24 * 60);
  return shortTime(`${Math.floor(m / 60)}:${m % 60}`);
}

/**
 * Adds a plan slot, or edits `item`. Picking a subject is all a new slot needs: the length starts at 50 minutes and
 * the time at the day's next free one, both a tap away from changing. A slot is called after its topic or subject;
 * only one without a subject is given a name. New breaks come from AddBreak; this form edits them.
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
  onRepeat,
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
  /** Opens the Repeat sheet for the slot being edited, with the slot as the form has it now. A new slot only ticks Repeat daily. */
  onRepeat?: (draft: SlotInput) => void;
  onCancel: () => void;
}) {
  const w = useAimWords();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  // New slots are study slots; one saved earlier as a task or a break stays what it was.
  const kind: SlotInput["kind"] = !item || item.kind === "revision" ? "session" : item.kind;
  const isBreak = kind === "break";
  const lengths = isBreak ? LENGTHS.break : LENGTHS.study;
  const [subjectId, setSubjectId] = useState(item?.subjectId ?? "");
  const [topicId, setTopicId] = useState(item?.topicId ?? "");
  const [planDate, setPlanDate] = useState(date);
  /** The time as the student set it. Until then a new slot follows the day's next free time. */
  const [ownTime, setOwnTime] = useState<string | null>(item?.startTime?.slice(0, 5) ?? null);
  // Kept up to date, so a form left open for a while doesn't suggest a time that has passed.
  const [openedAt] = useState(() => serverClock.now());
  const now = localTime(new Date(useServerClock() ?? openedAt), timeZone);
  const [timeOpen, setTimeOpen] = useState(false);
  const [minutes, setMinutes] = useState(item ? (item.durationMinutes ? String(item.durationMinutes) : "") : "50");
  const [customLength, setCustomLength] = useState(!lengths.includes(Number(minutes)));
  const [mandatory, setMandatory] = useState(item?.mandatory ?? false);
  /** Asking whether to make the slot mandatory. */
  const [asking, setAsking] = useState(false);
  /** Saved as mandatory, and its day has come, so it stays that way. */
  const locked = !!item?.mandatory && date <= days[0];
  /** The shortest a locked slot can be: what it was saved as. */
  const shortest = locked ? (item?.durationMinutes ?? DEFAULT_SLOT_MINUTES) : 1;
  /** A new slot's own tick. A saved one repeats or not, which only its Repeat sheet changes. */
  const [repeatNew, setRepeatNew] = useState(false);
  const repeatDaily = item ? !!item.repeatsDaily : repeatNew;
  const [addingSubject, setAddingSubject] = useState(false);
  const subject = choices.find((c) => c.id === subjectId);
  const topic = subject?.topics.find((t) => t.id === topicId);
  const fallbackTitle = isBreak ? "Break" : (topic?.name.split(" \u00b7 ").pop() ?? subject?.name ?? "");
  /** Something without a subject, which is known by its name alone. */
  const [other, setOther] = useState(!isBreak && (item ? !item.subjectId : !choices.length));
  const [title, setTitle] = useState(other ? (item?.title ?? "") : "");
  /** The saved name still fits while the slot is about the same thing, so one given earlier stays. */
  const sameAbout = !!item && (isBreak || (!other && subjectId === (item.subjectId ?? "") && topicId === (item.topicId ?? "")));
  /** Add was pressed with nothing to study picked. */
  const [nothingPicked, setNothingPicked] = useState(false);

  const length = Math.round(Number(minutes)) || 0;
  const daySlots = slotsOn(planDate, now);
  const startTime = ownTime ?? nextFreeStart(daySlots, length || DEFAULT_SLOT_MINUTES, planDate === days[0] ? timeToMinutes(now) : null) ?? "";
  /** The later slots that move on to fit a break in. */
  const placed = item?.startTime?.slice(0, 5) === startTime && item.durationMinutes === length && planDate === date;
  const moves = isBreak && !placed && item?.status !== "done" && item?.status !== "skipped" && startTime && length ? (makeRoom(daySlots, startTime, length) ?? []) : [];
  const firstMoved = moves.length ? daySlots.find((s) => s.id === moves[0].id) : undefined;
  /** Another slot on at the same time, which only a time picked by hand can cause. */
  const clash = startTime && length ? overlapping(daySlots.filter((s) => !moves.some((m) => m.id === s.id)), startTime, length) : undefined;
  const plannedFor = startTime && `${shortTime(startTime)}${length ? ` to ${endTime(startTime, length)}` : ""}`;
  // With no time to suggest there is nothing to fold away.
  const showTime = timeOpen || !startTime;

  const details = {
    kind,
    title: other ? title.trim() : sameAbout ? item.title : fallbackTitle,
    note: item?.note ?? undefined,
    planDate,
    durationMinutes: minutes ? Math.round(Number(minutes)) : null,
    subjectId: isBreak ? null : subjectId || null,
    topicId: isBreak ? null : topicId || null,
    mandatory: !isBreak && mandatory,
    // Left out when it doesn't repeat: "false" would stop a repeat that couldn't be loaded.
    repeatDaily: repeatDaily || undefined,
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
      <form ref={form} className="st-plan-form" onSubmit={submit} aria-label={isBreak ? "Edit break" : item ? "Edit slot" : "Add a slot"}>
        {!isBreak && (
          <Question label={`What will you ${w.doing}?`}>
            <div className="st-plan-row">
              <Select
                aria-label={cap(w.subject.one)}
                placeholder={`Choose ${w.subject.a} ${w.subject.one}`}
                value={other ? OTHER : subjectId}
                options={[
                  ...choices.map((c) => ({ value: c.id, label: c.name })),
                  { value: OTHER, label: "Something else" },
                  { value: NEW_SUBJECT, label: `Add ${w.subject.one}`, icon: "plus" },
                ]}
                onChange={(v) => (v === NEW_SUBJECT ? setAddingSubject(true) : v === OTHER ? pickOther() : pickSubject(v))}
              />
              {!!subject?.topics.length && (
                <Select aria-label={cap(w.topic.one)} value={topicId} options={topicOptions(subject, `Any ${w.topic.one}`)} onChange={setTopicId} />
              )}
            </div>
            {nothingPicked && (
              <p role="alert" className="st-plan-error">
                Pick a subject first, or choose Something else.
              </p>
            )}
          </Question>
        )}

        {other && (
          <div className="sb-field">
            <label className="sb-label" htmlFor={`${id}-title`}>
              Name
            </label>
            <input
              id={`${id}-title`}
              className="sb-input"
              value={title}
              maxLength={200}
              required
              placeholder="Like Mock test or Reading"
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        )}

        <Question label="For how long?">
          <div className="st-picks">
            {lengths.map((m) => (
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
              {dayLabel(planDate, days[0])}
              {item?.startedAt ? `, started ${shortTime(item.startedAt)}` : startTime && `, ${plannedFor}`}
            </strong>
            {item?.startedAt && startTime && <span>{`Planned for ${plannedFor}`}</span>}
            {ownTime === null && <span>{startTime ? "Your next free time" : "Pick a start time"}</span>}
          </span>
          {startTime && (
            <Button size="sm" variant="ghost" aria-expanded={timeOpen} onClick={() => setTimeOpen((o) => !o)}>
              {timeOpen ? "Close" : "Change"}
            </Button>
          )}
        </div>
        {firstMoved && (
          <p className="sb-hint" role="status">
            {`${firstMoved.title}${moves.length > 1 ? ` and ${moves.length - 1} more` : ""} will start later to make room, from ${shortTime(moves[0].startTime)}.`}
          </p>
        )}
        {clash && (
          <p className="sb-hint" role="status">
            {`This overlaps ${clash.title}, ${shortTime(clash.startTime!)} to ${endTime(clash.startTime!, clash.durationMinutes ?? 0)}. You can still save it.`}
          </p>
        )}
        {showTime && (
          <div className="st-plan-row">
            <div className="sb-field">
              <label className="sb-label" htmlFor={`${id}-day`}>
                Day
              </label>
              <Select
                id={`${id}-day`}
                value={planDate}
                disabled={running || locked || item?.status === "done"}
                options={days.map((d) => ({ value: d, label: dayLabel(d, days[0]) }))}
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
            {!isBreak && (
              <Pick
                on={mandatory}
                disabled={locked}
                onPick={() => (mandatory ? setMandatory(false) : setAsking(true))}
              >
                <Icon name={locked ? "lock" : "flame"} size={16} />
                Mandatory
              </Pick>
            )}
            <Pick
              on={repeatDaily}
              popup={!!onRepeat}
              onPick={() => {
                if (!onRepeat) setRepeatNew(!repeatNew);
                else if (hasWhat()) onRepeat({ ...details, startTime });
              }}
            >
              <Icon name="repeat" size={16} />
              {onRepeat ? "Repeat" : "Repeat daily"}
            </Pick>
          </div>
          {mandatory && (
            <p className="st-extras-note">
              This slot is done only after its full time.
              {locked ? " It\u2019s locked for today, so it can\u2019t be deleted or moved to another day." : !onToday && " It locks when its day comes."}
            </p>
          )}
          {repeatDaily && (
            <p className="st-extras-note">
              {item ? "It\u2019s on every day after this one, and changes you save here apply to those days, too." : `It will be on every day after ${onToday ? "today" : "this one"}, too.`}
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
            body={`It will be done only after its full time, so ending early leaves it open. ${onToday ? "Once saved, it\u2019s locked for today" : "When that day comes, it\u2019s locked"}: you can\u2019t undo this, delete the slot or move it to another day.`}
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
    </>
  );
}

/** One question of a form, with its answers under it. */
export function Question({ label, children }: { label: string; children: ReactNode }) {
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

/** An answer to tap. */
function Pick({
  on,
  popup,
  disabled,
  onPick,
  children,
}: {
  on: boolean;
  /** It opens a sheet to choose in. */
  popup?: boolean;
  disabled?: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="st-pick"
      aria-pressed={on}
      aria-haspopup={popup ? "dialog" : undefined}
      disabled={disabled}
      onClick={onPick}
    >
      {children}
    </button>
  );
}
