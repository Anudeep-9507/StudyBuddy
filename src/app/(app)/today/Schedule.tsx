"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Icon } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { relativeDay, type ISODate } from "@/lib/study-loop/dates";
import { deletePlanItem, reorderPlanItems, savePlanItem, type BlockInput } from "@/lib/study-loop/server/planner-actions";
import type { FocusChoice, TodayData } from "@/lib/study-loop/server/queries";
import { reorderAgenda, type AgendaEntry } from "@/lib/study-loop/today";
import { BlockForm, dayLabel } from "./BlockForm";

/** "50m" under an hour, "1h 05m" above: the schedule's compact durations. */
function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

/** The plan for today and the next six days: add, edit, reorder and delete blocks, and start today's next one. */
export function Schedule({
  today,
  agenda: todayAgenda,
  ahead,
  choices,
  runningId,
  onStart,
}: {
  today: ISODate;
  agenda: AgendaEntry[];
  ahead: TodayData["ahead"];
  choices: FocusChoice[];
  runningId: string | null;
  onStart: (a: AgendaEntry) => void;
}) {
  const toaster = useToaster();
  const [picked, setPicked] = useState<ISODate>(today);
  /** The block being edited, "new" for the add form, or null. */
  const [open, setOpen] = useState<AgendaEntry | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = [today, ...ahead.map((d) => d.date)];
  const date = days.includes(picked) ? picked : today;
  const isToday = date === today;
  const planned = isToday ? todayAgenda : (ahead.find((d) => d.date === date)?.agenda ?? []);

  // Reordering. The new order shows at once and falls back to the saved one if the save fails.
  const [, startSaving] = useTransition();
  const [saved, setSaved] = useOptimistic<{ date: ISODate; ids: string[] } | null>(null);
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const order = drag?.ids ?? (saved?.date === date ? saved.ids : null);
  const agenda = order ? reorderAgenda(planned, order) : planned;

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
  const grab = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    setDrag({ id, ids: agenda.map((a) => a.id) });
  };
  const dragOver = useEffectEvent((e: globalThis.PointerEvent) => {
    if (!drag || !list.current) return;
    // The slot under the pointer. Rows are measured each time because they trade places as the block moves.
    const rows = [...list.current.children].map((el) => el.getBoundingClientRect());
    const to = Math.max(0, rows.filter((r) => e.clientY > r.top).length - 1);
    if (drag.ids[to] !== drag.id) setDrag({ ...drag, ids: moved(drag.ids, drag.id, to) });
  });
  const drop = useEffectEvent((keep: boolean) => {
    if (!drag) return;
    setDrag(null);
    if (keep) saveOrder(drag.ids);
  });
  // Listened for on the window: the grip itself moves in the page as rows trade places, which would end a capture.
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return;
    const move = (e: globalThis.PointerEvent) => dragOver(e);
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
  }, [dragging]);
  const nudge = (e: KeyboardEvent<HTMLButtonElement>, a: AgendaEntry, i: number) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const to = i + (e.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= agenda.length) return;
    saveOrder(moved(agenda.map((x) => x.id), a.id, to));
    setAnnouncement(`${a.title}, now ${to + 1} of ${agenda.length}.`);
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
    // Only today's next block can be started.
    if (!isToday) return a.status === "next" || a.status === "now" ? "planned" : a.status;
    return a.id === runningId ? "now" : a.status === "now" && !runningId ? "next" : a.status;
  };
  return (
    <section aria-label="Schedule" className="st-card st-schedule">
      <div className="st-schedule-top">
        <div className="st-schedule-head">
          <h2 className="st-card-title">{isToday ? "Today\u2019s Schedule" : "Schedule"}</h2>
          <button type="button" className="st-btn st-btn-tint st-btn-h8" aria-expanded={open === "new"} onClick={() => show(open === "new" ? null : "new")}>
            <Icon name="plus" size={14} />
            <span>Add block</span>
          </button>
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

        {open && (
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
        )}

        {agenda.length ? (
          <ol className="st-timeline" ref={list}>
            {agenda.map((a, i) => {
              const state = stateOf(a);
              const prev = i > 0 ? stateOf(agenda[i - 1]) : null;
              const minutes = a.planItem.durationMinutes;
              return (
                <li key={a.id} className={`st-block is-${state}${drag?.id === a.id ? " is-dragging" : ""}`}>
                  {agenda.length > 1 && (
                    <button
                      type="button"
                      className="st-block-grip"
                      aria-label={`Move ${a.title}. Use the up and down arrow keys`}
                      onPointerDown={(e) => grab(e, a.id)}
                      onKeyDown={(e) => nudge(e, a, i)}
                    >
                      <Icon name="grip" size={16} />
                    </button>
                  )}
                  <span className="st-block-time">{a.time}</span>
                  <div className="st-block-rail">
                    {i > 0 && <span aria-hidden="true" className={prev === "done" ? "st-rail-up is-lit" : "st-rail-up"} />}
                    {i < agenda.length - 1 && (
                      <span aria-hidden="true" className={state === "done" ? "st-rail-down is-lit" : "st-rail-down"} />
                    )}
                    <span className="st-block-node">
                      {state === "done" && <Icon name="check" size={12} />}
                      {state === "now" && <span className="st-block-pulse st-live-pulse" />}
                    </span>
                  </div>
                  <div className="st-block-row">
                    <button type="button" className="st-block-title" onClick={() => show(a)}>
                      {a.title}
                      <span className="sr-only">
                        {state === "done" ? ", done" : state === "now" ? ", in focus" : state === "skipped" ? ", skipped" : ""}. Edit
                      </span>
                    </button>
                    {state === "now" ? (
                      <span className="st-block-pill">In focus</span>
                    ) : state === "next" ? (
                      <button type="button" className="st-btn st-btn-primary st-btn-h7" onClick={() => onStart(a)}>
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
        <span>
          {agenda.length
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
