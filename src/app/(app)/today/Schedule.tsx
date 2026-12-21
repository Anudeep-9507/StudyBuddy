"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Icon, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { addDays, relativeDay, type ISODate } from "@/lib/study-loop/dates";
import { deletePlanItem, reorderPlanItems, savePlanItem, type BlockInput } from "@/lib/study-loop/server/planner-actions";
import type { FocusChoice, Routine, TodayData } from "@/lib/study-loop/server/queries";
import { reorderAgenda, type AgendaEntry } from "@/lib/study-loop/today";
import { BlockForm, dayLabel } from "./BlockForm";
import { RepeatSchedule } from "./RepeatSchedule";
import { BlockHistory, ScheduleHistory } from "./ScheduleHistory";

/** "50m" under an hour, "1h 05m" above: the schedule's compact durations. */
function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

/** A block being dragged. Rows keep their place in the page and only shift visually until it is dropped. */
interface Drag {
  id: string;
  from: number;
  to: number;
  /** Pointer position in the page when it was picked up, and how far the block has moved since. */
  startY: number;
  dy: number;
  rows: { top: number; height: number }[];
  /** Let go, and gliding into its slot. */
  settling: boolean;
}

const SETTLE_MS = 180;
/** How far a mouse moves on a row before it counts as a drag rather than a click. */
const DRAG_START_PX = 5;

/** How far the dragged block sits from its old place once it is in slot `to`. */
function slotOffset({ from, to, rows }: Drag): number {
  const passed = to > from ? rows.slice(from + 1, to + 1) : rows.slice(to, from);
  return passed.reduce((n, r) => n + r.height, 0) * (to > from ? 1 : -1);
}

/** Where a row is drawn during a drag, relative to its place in the page. */
function shiftOf(d: Drag, i: number): number {
  if (i === d.from) return d.settling ? slotOffset(d) : d.dy;
  const height = d.rows[d.from].height;
  if (i > d.from && i <= d.to) return -height;
  if (i < d.from && i >= d.to) return height;
  return 0;
}

/** The plan for today and the next six days: add, edit, reorder and delete blocks, and start today's next one. */
export function Schedule({
  today,
  agenda: todayAgenda,
  ahead,
  choices,
  runningId,
  onBreak,
  onStart,
  routine,
}: {
  today: ISODate;
  agenda: AgendaEntry[];
  ahead: TodayData["ahead"];
  choices: FocusChoice[];
  runningId: string | null;
  /** The running block is paused for a break. */
  onBreak: boolean;
  onStart: (a: AgendaEntry) => void;
  /** The daily routine, when the student repeats a schedule every day. */
  routine: Routine | null;
}) {
  const toaster = useToaster();
  const [picked, setPicked] = useState<ISODate>(today);
  /** The block being edited, "new" for the add form, or null. */
  const [open, setOpen] = useState<AgendaEntry | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  /** Set by a drag so the click that ends it doesn't open the block. */
  const swallowClick = useRef(false);
  /** The block that just moved, lit up for a moment so the eye can find it. */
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
  /** The day as it would be if the block were dropped now, so times update while it moves. */
  const preview = drag ? reorderAgenda(planned, moved(agenda.map((a) => a.id), drag.id, drag.to)) : agenda;
  const place = (ids: string[], a: AgendaEntry, to: number) => {
    saveOrder(ids);
    setJustMoved(a.id);
    setAnnouncement(`${a.title}, now ${to + 1} of ${ids.length}.`);
  };
  const lift = (id: string, clientY: number) => {
    const from = agenda.findIndex((a) => a.id === id);
    if (drag || from < 0 || !list.current) return;
    const rows = [...list.current.querySelectorAll<HTMLElement>(".st-block")].map((el) => ({ top: el.offsetTop, height: el.offsetHeight }));
    setDrag({ id, from, to: from, startY: clientY + window.scrollY, dy: 0, rows, settling: false });
  };
  const pressRow = (e: PointerEvent<HTMLLIElement>, id: string) => {
    swallowClick.current = false;
    if (e.button !== 0 || agenda.length < 2) return;
    const target = e.target as HTMLElement;
    if (target.closest(".st-block-grip")) lift(id, e.clientY);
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
  // Once the block has glided into its slot, the page takes the new order.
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

  const show = (next: AgendaEntry | "new" | null) => {
    setOpen(next);
    setError(null);
  };

  const save = async (input: BlockInput) => {
    setBusy(true);
    setError(null);
    const res = await savePlanItem(input, editing?.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    show(null);
    const on = input.planDate ?? date;
    setPicked(on);
    toaster.show({
      tone: "success",
      title: editing ? "Block saved." : `Added ${on === today ? "to today" : relativeDay(on, today).replace(/^tomorrow$/, "for tomorrow")}.`,
      body: input.title,
    });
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
    toaster.show({ tone: "success", title: "Block deleted.", body: editing.title });
  };

  const done = agenda.filter((a) => a.status === "done").length;
  const total = agenda.reduce((n, a) => n + (a.planItem.durationMinutes ?? 0), 0);
  const stateOf = (a: AgendaEntry) => {
    // Only today's next block, and its mandatory ones, can be started.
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
                className={`st-btn st-btn-quiet st-btn-h8${routine ? " is-repeating" : ""}`}
                aria-haspopup="dialog"
                onClick={() => setRepeatOpen(true)}
              >
                <Icon name="restart" size={14} />
                <span>{routine ? "Repeats daily" : "Repeat"}</span>
              </button>
            )}
            <button type="button" className="st-btn st-btn-quiet st-btn-h8" aria-haspopup="dialog" onClick={() => setHistoryOpen(true)}>
              <Icon name="later" size={14} />
              <span>History</span>
            </button>
            <button type="button" className="st-btn st-btn-tint st-btn-h8" aria-haspopup="dialog" onClick={() => show("new")}>
              <Icon name="plus" size={14} />
              <span>Add block</span>
            </button>
          </div>
        </div>

        <div className="st-days" role="group" aria-label="Day to plan">
          {days.map((d, i) => (
            <button
              key={d}
              type="button"
              className={d === date ? "st-btn st-btn-h8 st-btn-primary" : "st-btn st-btn-h8 st-btn-quiet"}
              aria-pressed={d === date}
              onClick={() => {
                setPicked(d);
                show(null);
              }}
            >
              {dayLabel(d, i)}
            </button>
          ))}
        </div>

        <Modal
          open={!!open}
          title={editing ? editing.title : "Add a block"}
          size={editing ? "lg" : "md"}
          description={
            editing
              ? "Its timeline so far, and what it covers, when it starts and how long it runs."
              : `Plan a study block, task or break for ${days.indexOf(date) < 2 ? dayLabel(date, days.indexOf(date)).toLowerCase() : dayLabel(date, days.indexOf(date))}.`
          }
          onClose={() => show(null)}
        >
          {open && (
            <div className={editing ? "st-block-modal" : undefined}>
              {editing && (
                <BlockHistory
                  planItemId={editing.id}
                  today={today}
                  version={`${editing.status}|${editing.time}|${runningId === editing.id}|${onBreak}`}
                />
              )}
              <BlockForm
                key={editing?.id ?? `new-${date}`}
                item={editing?.planItem}
                date={date}
                days={days}
                choices={choices}
                running={!!editing && editing.id === runningId}
                busy={busy}
                error={error}
                onSave={(input) => void save(input)}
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
                className="st-drop-slot"
                style={{ top: drag.rows[drag.from].top + slotOffset(drag), height: drag.rows[drag.from].height }}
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
                  className={`st-block is-${state}${lifted ? " is-dragging" : ""}${lifted && settling ? " is-settling" : ""}${lit ? " is-moved" : ""}`}
                  style={drag ? { transform: `translateY(${shiftOf(drag, i)}px)` } : undefined}
                  onPointerDown={(e) => pressRow(e, a.id)}
                  onAnimationEnd={lit ? () => setJustMoved(null) : undefined}
                >
                  {agenda.length > 1 && (
                    <button
                      type="button"
                      className="st-block-grip"
                      aria-label={`Move ${a.title}. Use the up and down arrow keys`}
                      onKeyDown={(e) => nudge(e, a, i)}
                    >
                      <Icon name="grip" size={16} />
                    </button>
                  )}
                  <span className="st-block-time">{preview[at]?.time ?? a.time}</span>
                  <div className="st-block-rail">
                    {at > 0 && <span aria-hidden="true" className={prev === "done" ? "st-rail-up is-lit" : "st-rail-up"} />}
                    {at < agenda.length - 1 && (
                      <span aria-hidden="true" className={state === "done" ? "st-rail-down is-lit" : "st-rail-down"} />
                    )}
                    <span className="st-block-node">
                      {state === "done" && <Icon name="check" size={12} />}
                      {state === "now" && <span className="st-block-pulse st-live-pulse" />}
                    </span>
                  </div>
                  <div className="st-block-row">
                    <div className="st-block-name">
                      <button type="button" className="st-block-title" onClick={(e) => (e.detail === 0 || !swallowClick.current) && show(a)}>
                        {a.title}
                        <span className="sr-only">
                          {state === "done" ? ", done" : state === "now" ? (onBreak ? ", on a break" : ", in focus") : state === "skipped" ? ", skipped" : ""}. Edit
                        </span>
                      </button>
                      {a.planItem.mandatory && <span className="st-block-must">Mandatory</span>}
                    </div>
                    {state === "now" ? (
                      <span className={onBreak ? "st-block-pill is-rest" : "st-block-pill"}>{onBreak ? "On a break" : "In focus"}</span>
                    ) : state === "next" || (isToday && state === "planned" && a.planItem.mandatory) ? (
                      // A mandatory block can be started out of turn, so an earlier optional one never holds up the streak.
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
          <p className="st-schedule-empty">
            {isToday
              ? "Nothing planned for today. Add a few study blocks and they line up here, with the next one ready to start."
              : "Nothing planned for this day yet."}
          </p>
        )}
      </div>

      <div className="st-schedule-foot">
        <span className={drag ? "st-sort-hint" : undefined}>
          {drag
            ? `Drop at ${drag.to + 1} of ${agenda.length}${preview[drag.to]?.time ? `, starts ${preview[drag.to].time}` : ""}`
            : agenda.length
            ? `${done} of ${agenda.length} blocks completed · ${total ? `${formatMinutes(total)} total` : "no durations set"}`
            : "No blocks yet"}
        </span>
        <Link href="/planner" className="st-link">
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
        blocks={planned.length}
        nextDayBlocks={(ahead.find((d) => d.date === addDays(date, 1))?.agenda ?? []).filter((a) => a.planItem.status === "planned").length}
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
        title="Delete this block?"
        body="Focus time you already logged stays."
        cancelLabel="Keep it"
        confirmLabel="Delete block"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
