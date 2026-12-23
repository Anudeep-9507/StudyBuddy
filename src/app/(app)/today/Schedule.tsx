"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, EmptyState, Icon, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { serverClock } from "@/lib/study-loop/clock";
import { addDays, localTime, relativeDay, type ISODate } from "@/lib/study-loop/dates";
import { deletePlanItem, reorderPlanItems, savePlanItem, type SlotInput } from "@/lib/study-loop/server/plan-actions";
import type { FocusChoice, Routine, TodayData } from "@/lib/study-loop/server/queries";
import { reorderAgenda, type AgendaEntry } from "@/lib/study-loop/today";
import { SlotForm, dayLabel } from "./SlotForm";
import { RepeatSchedule } from "./RepeatSchedule";
import { ScheduleHistory, SlotHistory, useSlotHistory } from "./ScheduleHistory";

/** "50m" under an hour, "1h 05m" above: the schedule's compact durations. */
function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

/** A slot as it was just saved, with its new id. */
export type NewSlot = SlotInput & { id: string };

/** Asks the schedule to open a slot's form, or the add form with no slot. A new object each time it is asked. */
export interface OpenRequest {
  slotId: string | null;
}

/** A slot being dragged. Rows keep their place in the page and only shift visually until it is dropped. */
interface Drag {
  id: string;
  from: number;
  to: number;
  /** Pointer position in the page when it was picked up, and how far the slot has moved since. */
  startY: number;
  dy: number;
  rows: { top: number; height: number }[];
  /** Let go, and gliding into place. */
  settling: boolean;
}

const SETTLE_MS = 180;
/** How far a mouse moves on a row before it counts as a drag rather than a click. */
const DRAG_START_PX = 5;

/** How far the dragged slot sits from its old place once it is in place `to`. */
function dropOffset({ from, to, rows }: Drag): number {
  const passed = to > from ? rows.slice(from + 1, to + 1) : rows.slice(to, from);
  return passed.reduce((n, r) => n + r.height, 0) * (to > from ? 1 : -1);
}

/** Where a row is drawn during a drag, relative to its place in the page. */
function shiftOf(d: Drag, i: number): number {
  if (i === d.from) return d.settling ? dropOffset(d) : d.dy;
  const height = d.rows[d.from].height;
  if (i > d.from && i <= d.to) return -height;
  if (i < d.from && i >= d.to) return height;
  return 0;
}

/** The plan for today and the next six days: add, edit, reorder and delete slots, and start today's next one. */
export function Schedule({
  today,
  agenda: todayAgenda,
  ahead,
  choices,
  runningId,
  onBreak,
  onStart,
  onStartNow,
  timeZone,
  routine,
  request,
}: {
  today: ISODate;
  agenda: AgendaEntry[];
  ahead: TodayData["ahead"];
  choices: FocusChoice[];
  runningId: string | null;
  /** The running slot is paused for a break. */
  onBreak: boolean;
  onStart: (a: AgendaEntry) => void;
  /** Runs the timer for a slot that was just added. Null while a timer is already running. */
  onStartNow: ((slot: NewSlot) => void) | null;
  /** The student's time zone, for noting the current time. */
  timeZone: string;
  /** The daily routine, when the student repeats a schedule every day. */
  routine: Routine | null;
  /** The timer's and goal card's way to open a form here. */
  request: OpenRequest | null;
}) {
  const toaster = useToaster();
  const [picked, setPicked] = useState<ISODate>(today);
  /** The day picker is folded to the day on show until it is clicked. */
  const [daysOpen, setDaysOpen] = useState(false);
  /** The slot being edited, "new" for the add form, or null. */
  const [open, setOpen] = useState<AgendaEntry | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [seenRequest, setSeenRequest] = useState(request);
  if (request !== seenRequest) {
    setSeenRequest(request);
    setPicked(today);
    setError(null);
    setOpen(request && ((request.slotId && todayAgenda.find((a) => a.id === request.slotId)) || "new"));
  }

  const days = [today, ...ahead.map((d) => d.date)];
  const date = days.includes(picked) ? picked : today;
  const isToday = date === today;
  const planned = isToday ? todayAgenda : (ahead.find((d) => d.date === date)?.agenda ?? []);

  // Reordering. The new order shows at once and falls back to the saved one if the save fails.
  const [, startSaving] = useTransition();
  const [saved, setSaved] = useOptimistic<{ date: ISODate; ids: string[] } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** A mouse press on a row that may turn into a drag. */
  const press = useRef<{ id: string; x: number; y: number } | null>(null);
  /** Set by a drag so the click that ends it doesn't open the slot. */
  const swallowClick = useRef(false);
  /** The slot that just moved, lit up for a moment so the eye can find it. */
  const [justMoved, setJustMoved] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const agenda = saved?.date === date ? reorderAgenda(planned, saved.ids) : planned;

  const saveOrder = (ids: string[]) => {
    if (ids.every((id, i) => id === planned[i]?.id)) return;
    startSaving(async () => {
      setSaved({ date, ids });
      const res = await reorderPlanItems(date, ids);
      if (!res.ok) toaster.show({ tone: "danger", title: res.error });
    });
  };
  const moved = (ids: string[], id: string, to: number) => {
    const rest = ids.filter((x) => x !== id);
    rest.splice(to, 0, id);
    return rest;
  };
  /** The day as it would be if the slot were dropped now, so times update while it moves. */
  const preview = drag ? reorderAgenda(planned, moved(agenda.map((a) => a.id), drag.id, drag.to)) : agenda;
  const place = (ids: string[], a: AgendaEntry, to: number) => {
    saveOrder(ids);
    setJustMoved(a.id);
    setAnnouncement(`${a.title}, now ${to + 1} of ${ids.length}.`);
  };
  const lift = (id: string, clientY: number) => {
    const from = agenda.findIndex((a) => a.id === id);
    if (drag || from < 0 || !list.current) return;
    const rows = [...list.current.querySelectorAll<HTMLElement>(".st-slot")].map((el) => ({ top: el.offsetTop, height: el.offsetHeight }));
    setDrag({ id, from, to: from, startY: clientY + window.scrollY, dy: 0, rows, settling: false });
  };
  const pressRow = (e: PointerEvent<HTMLLIElement>, id: string) => {
    swallowClick.current = false;
    if (e.button !== 0 || agenda.length < 2) return;
    const target = e.target as HTMLElement;
    if (target.closest(".st-slot-grip")) lift(id, e.clientY);
    // With a mouse the whole row drags. Touch keeps to the grip, so a swipe still scrolls the page.
    else if (e.pointerType === "mouse" && !target.closest(".st-btn")) press.current = { id, x: e.clientX, y: e.clientY };
  };
  const pointerMoved = useEffectEvent((e: globalThis.PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_START_PX) {
      press.current = null;
      swallowClick.current = true;
      lift(p.id, p.y);
      return;
    }
    if (!drag || drag.settling) return;
    const { from, rows } = drag;
    const last = rows[rows.length - 1];
    // Kept inside the list, with a little give at each end.
    const dy = Math.min(last.top + last.height - rows[from].top - rows[from].height + 12, Math.max(rows[0].top - rows[from].top - 12, e.clientY + window.scrollY - drag.startY));
    const top = rows[from].top + dy;
    const bottom = top + rows[from].height;
    const below = rows.filter((r, j) => j > from && bottom > r.top + r.height / 2).length;
    const above = rows.filter((r, j) => j < from && top < r.top + r.height / 2).length;
    setDrag({ ...drag, dy, to: from + below - above });
  });
  const drop = useEffectEvent((keep: boolean) => {
    press.current = null;
    if (!drag || drag.settling) return;
    setDrag({ ...drag, to: keep ? drag.to : drag.from, settling: true });
  });
  // Listened for on the window, so the drag goes on when the pointer leaves the row.
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => pointerMoved(e);
    const up = () => drop(true);
    const cancel = () => drop(false);
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") drop(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);
  // Once the slot has glided into place, the page takes the new order.
  const land = useEffectEvent(() => {
    if (!drag) return;
    setDrag(null);
    const a = agenda.find((x) => x.id === drag.id);
    if (a && drag.to !== drag.from) place(moved(agenda.map((x) => x.id), a.id, drag.to), a, drag.to);
  });
  const settling = !!drag?.settling;
  useEffect(() => {
    if (!settling) return;
    const t = setTimeout(() => land(), SETTLE_MS);
    return () => clearTimeout(t);
  }, [settling]);
  const nudge = (e: KeyboardEvent<HTMLButtonElement>, a: AgendaEntry, i: number) => {
    if (drag || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const to = i + (e.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= agenda.length) return;
    place(moved(agenda.map((x) => x.id), a.id, to), a, to);
  };
  const editing = open && open !== "new" ? open : undefined;
  const history = useSlotHistory(editing?.id ?? null, editing ? `${editing.status}|${editing.time}|${runningId === editing.id}|${onBreak}` : "");

  const show = (next: AgendaEntry | "new" | null) => {
    setOpen(next);
    setError(null);
  };

  /** The slots that take up time on a day, for finding a free start. The one being edited doesn't count, and the running one counts from `now`. */
  const slotsOn = (day: ISODate, now: string) =>
    (day === today ? todayAgenda : (ahead.find((d) => d.date === day)?.agenda ?? []))
      .filter((a) => a.id !== editing?.id && a.planItem.status === "planned")
      .map((a) => (a.id === runningId ? { ...a.planItem, startTime: now } : a.planItem));

  const save = async (input: SlotInput, run?: (slot: NewSlot) => void) => {
    setBusy(true);
    setError(null);
    const res = await savePlanItem(input, editing?.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    show(null);
    if (res.repeatFailed) {
      toaster.show({ tone: "danger", title: "The slot is saved, but not its daily repeat.", body: "Open the slot and try Repeat daily again." });
      if (!run) return;
    }
    const on = input.planDate ?? date;
    setPicked(on);
    if (run) {
      run({ ...input, id: res.id });
      return;
    }
    toaster.show({
      tone: "success",
      title: editing ? "Slot saved." : `Added ${on === today ? "to today" : relativeDay(on, today).replace(/^tomorrow$/, "for tomorrow")}.`,
      body: input.repeatDaily ? `${input.title}, repeats daily` : input.title,
    });
  };

  /** "Start now": the current minute becomes the start time, and the timer runs. */
  const startNow = (input: Omit<SlotInput, "startTime">) => {
    if (!onStartNow) return;
    void save({ ...input, startTime: localTime(new Date(serverClock.now()), timeZone) }, onStartNow);
  };

  const remove = async () => {
    setConfirmDelete(false);
    if (!editing) return;
    setBusy(true);
    const res = await deletePlanItem(editing.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    show(null);
    toaster.show({ tone: "success", title: "Slot deleted.", body: editing.title });
  };

  const done = agenda.filter((a) => a.status === "done").length;
  const total = agenda.reduce((n, a) => n + (a.planItem.durationMinutes ?? 0), 0);
  const stateOf = (a: AgendaEntry) => {
    // Only today's next slot, and its mandatory ones, can be started.
    if (!isToday) return a.status === "next" || a.status === "now" ? "planned" : a.status;
    return a.id === runningId ? "now" : a.status === "now" && !runningId ? "next" : a.status;
  };
  return (
    <section aria-label="Schedule" className="st-card st-schedule">
      <div className="st-schedule-top">
        <div className="st-schedule-head">
          <h2 className="st-card-title">{isToday ? "Today\u2019s Schedule" : "Schedule"}</h2>
          <div className="st-schedule-tools">
            {(planned.length > 0 || routine) && (
              <button
                type="button"
                className={`st-icon-btn${routine ? " is-repeating" : ""}`}
                aria-haspopup="dialog"
                aria-label={routine ? "Repeats daily. Change repeat" : "Repeat this schedule"}
                data-tip={routine ? "Repeats daily" : "Repeat"}
                onClick={() => setRepeatOpen(true)}
              >
                <Icon name="repeat" size={16} />
              </button>
            )}
            <button type="button" className="st-icon-btn" aria-haspopup="dialog" aria-label="Schedule history" data-tip="History" onClick={() => setHistoryOpen(true)}>
              <Icon name="later" size={16} />
            </button>
            <button type="button" className="st-btn st-btn-tint st-btn-h8" aria-haspopup="dialog" onClick={() => show("new")}>
              <Icon name="plus" size={14} />
              <span>Add slot</span>
            </button>
          </div>
        </div>

        <div className="st-days" role="group" aria-label="Day to plan">
          <button type="button" className="st-btn st-btn-h8 st-btn-primary st-days-toggle" aria-expanded={daysOpen} onClick={() => setDaysOpen((o) => !o)}>
            {dayLabel(date, days.indexOf(date))}
            <span className="sr-only">, {daysOpen ? "hide" : "show"} other days</span>
            <Icon name="down" size={14} />
          </button>
          {daysOpen && days.map((d, i) => d !== date && (
            <button
              key={d}
              type="button"
              className="st-btn st-btn-h8 st-btn-quiet st-day-option"
              onClick={() => {
                setPicked(d);
                setDaysOpen(false);
                show(null);
              }}
            >
              {dayLabel(d, i)}
            </button>
          ))}
        </div>

        <Modal
          open={!!open}
          title={editing ? editing.title : "Add a slot"}
          size={editing && !history.none ? "lg" : "md"}
          description={
            editing
              ? "Change what it covers, how long it runs or when it starts."
              : "Pick what to study. The rest is filled in, and you can change it."
          }
          onClose={() => show(null)}
        >
          {open && (
            <div className={editing ? "st-slot-modal" : undefined}>
              {editing && !history.none && <SlotHistory history={history} today={today} />}
              <SlotForm
                key={editing?.id ?? `new-${date}`}
                item={editing?.planItem}
                date={date}
                days={days}
                slotsOn={slotsOn}
                timeZone={timeZone}
                choices={choices}
                running={!!editing && editing.id === runningId}
                busy={busy}
                error={error}
                onSave={(input) => void save(input)}
                onStartNow={!editing && onStartNow ? startNow : undefined}
                onDelete={editing ? () => setConfirmDelete(true) : undefined}
                onCancel={() => show(null)}
              />
            </div>
          )}
        </Modal>

        {agenda.length ? (
          <ol className={`st-timeline${agenda.length > 1 ? " is-sortable" : ""}${drag ? " is-sorting" : ""}`} ref={list}>
            {drag && (
              <li
                aria-hidden="true"
                className="st-drop-gap"
                style={{ top: drag.rows[drag.from].top + dropOffset(drag), height: drag.rows[drag.from].height }}
              />
            )}
            {agenda.map((a, i) => {
              const state = stateOf(a);
              // Its place in the order on show, which differs from its place in the page during a drag.
              const at = drag ? preview.findIndex((x) => x.id === a.id) : i;
              const prev = at > 0 ? stateOf(preview[at - 1]) : null;
              const lifted = drag?.id === a.id;
              const lit = !drag && justMoved === a.id;
              const minutes = a.planItem.durationMinutes;
              return (
                <li
                  key={a.id}
                  className={`st-slot is-${state}${lifted ? " is-dragging" : ""}${lifted && settling ? " is-settling" : ""}${lit ? " is-moved" : ""}`}
                  style={drag ? { transform: `translateY(${shiftOf(drag, i)}px)` } : undefined}
                  onPointerDown={(e) => pressRow(e, a.id)}
                  onAnimationEnd={lit ? () => setJustMoved(null) : undefined}
                >
                  {agenda.length > 1 && (
                    <button
                      type="button"
                      className="st-slot-grip"
                      aria-label={`Move ${a.title}. Use the up and down arrow keys`}
                      onKeyDown={(e) => nudge(e, a, i)}
                    >
                      <Icon name="grip" size={16} />
                    </button>
                  )}
                  <span className="st-slot-time">{preview[at]?.time ?? a.time}</span>
                  <div className="st-slot-rail">
                    {at > 0 && <span aria-hidden="true" className={prev === "done" ? "st-rail-up is-lit" : "st-rail-up"} />}
                    {at < agenda.length - 1 && (
                      <span aria-hidden="true" className={state === "done" ? "st-rail-down is-lit" : "st-rail-down"} />
                    )}
                    <span className="st-slot-node">
                      {state === "done" && <Icon name="check" size={12} />}
                      {state === "now" && <span className="st-slot-pulse st-live-pulse" />}
                    </span>
                  </div>
                  <div className="st-slot-row">
                    <div className="st-slot-name">
                      <button type="button" className="st-slot-title" onClick={(e) => (e.detail === 0 || !swallowClick.current) && show(a)}>
                        {a.title}
                        <span className="sr-only">
                          {state === "done" ? ", done" : state === "now" ? (onBreak ? ", on a break" : ", in focus") : state === "skipped" ? ", skipped" : ""}. Edit
                        </span>
                      </button>
                      {a.planItem.mandatory && <span className="st-slot-must">Mandatory</span>}
                      {a.planItem.repeatsDaily && (
                        <span className="st-slot-daily" title="Repeats daily">
                          <Icon name="repeat" size={14} />
                          <span className="sr-only">Repeats daily</span>
                        </span>
                      )}
                    </div>
                    {state === "now" ? (
                      <span className={onBreak ? "st-slot-pill is-rest" : "st-slot-pill"}>{onBreak ? "On a break" : "In focus"}</span>
                    ) : state === "next" || (isToday && state === "planned" && a.planItem.mandatory) ? (
                      // A mandatory slot can be started out of turn, so an earlier optional one never holds up the streak.
                      <button type="button" className={`st-btn st-btn-h7 ${state === "next" ? "st-btn-primary" : "st-btn-tint"}`} onClick={() => onStart(a)}>
                        Start
                      </button>
                    ) : state === "skipped" ? (
                      <span className="st-meta">Skipped</span>
                    ) : (
                      minutes != null && <span className="st-meta">{shortMinutes(minutes)}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <EmptyState
            icon="calendar"
            title={isToday ? "Nothing planned for today" : `Nothing planned for ${relativeDay(date, today) === "tomorrow" ? "tomorrow" : dayLabel(date, days.indexOf(date))}`}
            body={isToday ? "Add a study slot and it lines up here, ready to start." : "Add a study slot to plan ahead."}
            action={
              <Button size="sm" variant="soft" icon="plus" onClick={() => show("new")}>
                Add slot
              </Button>
            }
          />
        )}
      </div>

      <div className="st-schedule-foot">
        <span className={drag ? "st-sort-hint" : undefined}>
          {drag
            ? `Drop at ${drag.to + 1} of ${agenda.length}${preview[drag.to]?.time ? `, starts ${preview[drag.to].time}` : ""}`
            : agenda.length
            ? `${done} of ${agenda.length} slots completed · ${total ? `${formatMinutes(total)} total` : "no durations set"}`
            : "No slots yet"}
        </span>
        <Link href="/calendar" className="st-link">
          Open calendar
        </Link>
      </div>

      <div className="sr-only" role="status">
        {announcement}
      </div>

      <RepeatSchedule
        open={repeatOpen}
        date={date}
        today={today}
        slots={planned.length}
        dailySlots={planned.filter((a) => a.planItem.repeatsDaily).length}
        nextDaySlots={(ahead.find((d) => d.date === addDays(date, 1))?.agenda ?? []).filter((a) => a.planItem.status === "planned" && !a.planItem.repeatsDaily).length}
        routine={routine}
        onClose={() => setRepeatOpen(false)}
        onRepeated={(d) => days.includes(d) && setPicked(d)}
      />

      <ScheduleHistory
        open={historyOpen}
        day={date}
        today={today}
        version={planned.map((a) => `${a.id}:${a.status}:${a.time}`).join(",") + `|${runningId ?? ""}|${onBreak}`}
        onClose={() => setHistoryOpen(false)}
      />

      <Dialog
        open={confirmDelete}
        title="Delete this slot?"
        body={`${editing?.planItem.repeatsDaily ? "Only this day\u2019s slot goes; it still repeats on the other days. " : ""}Focus time you already logged stays.`}
        cancelLabel="Keep it"
        confirmLabel="Delete slot"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
