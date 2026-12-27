"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, EmptyState, Icon, Modal, Skeleton } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { monthOf } from "@/lib/study-loop/calendar";
import { serverClock } from "@/lib/study-loop/clock";
import { addDays, daysBetween, localTime, relativeDay, shortTime, timeToMinutes, type ISODate } from "@/lib/study-loop/dates";
import { copySource, dateText, dayLabel, onDay, PLAN_REACH, slotsText } from "@/lib/study-loop/plan-days";
import { reach } from "@/lib/study-loop/reach";
import { deletePlanItem, reorderPlanItems, savePlanItem, type SlotInput } from "@/lib/study-loop/server/plan-actions";
import type { FocusChoice, Routine, TodayData } from "@/lib/study-loop/server/queries";
import { copySchedule, undoCopy } from "@/lib/study-loop/server/routine-actions";
import { DEFAULT_SLOT_MINUTES } from "@/lib/study-loop/timer";
import { playTimerSound } from "@/lib/study-loop/timer-sounds";
import { breakPlace, nextFreeStart, overlapping, reorderAgenda, shownTime, startsNow, type AgendaEntry, type BreakPlace } from "@/lib/study-loop/today";
import { AddBreak } from "./AddBreak";
import { CopySchedule } from "./CopySchedule";
import { DayGrid } from "./DayGrid";
import { SlotForm } from "./SlotForm";
import { BREAK_STEP, MAX_LENGTH, SlotQuick, stepOf } from "./SlotQuick";
import { SlotRepeat } from "./SlotRepeat";
import { RepeatSchedule } from "./RepeatSchedule";
import { ScheduleHistory, SlotHistory } from "./ScheduleHistory";
import { usePlanMonths } from "./usePlanMonths";

/** "50m" under an hour, "1h 05m" above: the schedule's compact durations. */
function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

/** "Right after Physics, 9:50 AM". */
function placeText({ startTime, after, before }: BreakPlace): string {
  const time = shortTime(startTime);
  return after ? `Right after ${after}, ${time}` : before ? `Up next, before ${before}` : `At ${time}`;
}

/** A slot as it was just saved, with its new id. */
export type NewSlot = SlotInput & { id: string };

/** Asks the schedule to open a slot's form, or the add form with no slot. A new object each time it is asked. */
export interface OpenRequest {
  slotId: string | null;
  /** The day to add it on. Today when left out. */
  day?: ISODate;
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

/**
 * The plan for one day, today first: add, edit, reorder and delete slots, and start today's next one. The arrows go a
 * day back or on, and the day between them opens a month to pick any other from, up to PLAN_REACH days ahead. Days that
 * are over can be looked back on, not changed. An empty day can take a copy of another day's schedule.
 */
export function Schedule({
  today,
  agenda: todayAgenda,
  yesterday,
  ahead,
  choices,
  runningId,
  minutesLeft,
  onBreak,
  onStart,
  onStartNow,
  timeZone,
  routine,
  request,
}: {
  today: ISODate;
  agenda: AgendaEntry[];
  yesterday: AgendaEntry[];
  ahead: TodayData["ahead"];
  choices: FocusChoice[];
  runningId: string | null;
  /** How long the running slot still takes, with the break it is on. */
  minutesLeft: number;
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
  /** The month the day picker shows, while it is open. */
  const [pickMonth, setPickMonth] = useState<string | null>(null);
  /** Copying a schedule to the day on show: the month to pick from and the picked day. Null while closed. */
  const [copying, setCopying] = useState<{ month: string; from: ISODate | null } | null>(null);
  /** The slot being edited, "new" for the add form, or null. */
  const [open, setOpen] = useState<AgendaEntry | "new" | null>(null);
  /** Where a new break would go, while its lengths are on show. */
  const [breakAt, setBreakAt] = useState<BreakPlace | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** A slot just saved for right now, while asking whether to start its timer. */
  const [startAsked, setStartAsked] = useState<NewSlot | null>(null);
  /** A slot deleted from its row, without opening its form. */
  const [deleting, setDeleting] = useState<AgendaEntry | null>(null);
  /** The slot a quick change is saving for. */
  /** Phones: the slot whose length, repeat and delete are showing. */
  const [toolsFor, setToolsFor] = useState<string | null>(null);
  const [quickBusy, setQuickBusy] = useState<string | null>(null);
  /** The slot whose Repeat is open, and what went wrong there. */
  const [repeating, setRepeating] = useState<AgendaEntry | null>(null);
  /** The slot as its edit form has it, when Repeat was opened from there. */
  const [repeatDraft, setRepeatDraft] = useState<SlotInput | null>(null);
  const [repeatError, setRepeatError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Past midnight the day on show would turn into yesterday, so the schedule moves on with it.
  const [seenToday, setSeenToday] = useState(today);
  if (today !== seenToday) {
    setSeenToday(today);
    setPicked(today);
    setPickMonth(null);
    setCopying(null);
    setStartAsked(null);
  }

  const [seenRequest, setSeenRequest] = useState(request);
  if (request !== seenRequest) {
    setSeenRequest(request);
    setPicked(request?.day ?? today);
    setError(null);
    setOpen(request && ((request.slotId && todayAgenda.find((a) => a.id === request.slotId)) || "new"));
  }

  const dayBefore = addDays(today, -1);
  const lastDay = addDays(today, PLAN_REACH);
  const date = picked > lastDay ? lastDay : picked;
  const isToday = date === today;
  const isPast = date < today;
  // Yesterday and the week ahead come with the page. Other days are loaded a month at a time, one day before they are needed.
  const near = new Map([[dayBefore, yesterday], [today, todayAgenda], ...ahead.map((d) => [d.date, d.agenda] as const)]);
  const isEmpty = !near.get(date)?.length;
  const { months, retry, patch } = usePlanMonths(
    [
      ...[addDays(date, -1), date, addDays(date, 1)].filter((d) => !near.has(d) && d <= lastDay).map(monthOf),
      ...(isEmpty && !isPast ? [monthOf(date)] : []),
      ...(pickMonth ? [pickMonth] : []),
      ...(copying ? [copying.month] : []),
      ...(copying?.from ? [monthOf(copying.from)] : []),
    ],
    ahead,
  );
  /** A day's slots, or null while they aren't loaded. */
  const agendaOf = (day: ISODate) => {
    const month = months[monthOf(day)]?.data;
    return near.get(day) ?? (month && (month.days.find((d) => d.date === day)?.agenda ?? []));
  };
  const loadedAgenda = agendaOf(date);
  const isReady = !!loadedAgenda;
  const planned = loadedAgenda ?? [];
  /** The days a slot can be put on: the week ahead, and the day on show. */
  const days = [today, ...ahead.map((d) => d.date)];
  if (!isPast && !days.includes(date)) days.push(date);

  // The day offered first when copying to this one.
  const month = months[monthOf(date)]?.data;
  const plannedDays = [...new Set([...near.keys(), ...(month?.days.map((d) => d.date) ?? [])])].filter((d) => d !== date && agendaOf(d)?.length);
  const firstSource = month ? copySource(plannedDays, month.before, date) : null;
  /** Known to have nothing to copy, as for someone who hasn't planned a day yet. */
  const nothingToCopy = !!month && !firstSource;
  const copyFrom = copying?.from ?? null;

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
  const section = useRef<HTMLElement>(null);
  const agenda = saved?.date === date ? reorderAgenda(planned, saved.ids) : planned;

  const sortable = !isPast && agenda.length > 1;

  const saveOrder = (ids: string[]) => {
    if (ids.every((id, i) => id === planned[i]?.id)) return;
    startSaving(async () => {
      setSaved({ date, ids });
      const res = await reach(reorderPlanItems(date, ids));
      if (!res.ok) toaster.show({ tone: "danger", title: res.error });
      else if (!near.has(date)) patch(date, reorderAgenda(planned, ids));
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
    playTimerSound("adjust");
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
    if (e.button !== 0 || !sortable) return;
    const target = e.target as HTMLElement;
    if (target.closest(".st-slot-grip")) lift(id, e.clientY);
    // With a mouse the whole row drags. Touch keeps to the grip, so a swipe still scrolls the page.
    else if (e.pointerType === "mouse" && !target.closest(".st-btn, .st-slot-quick")) press.current = { id, x: e.clientX, y: e.clientY };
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
  // As it is now, not as it was when the form opened: the timer or another tab may have changed it since.
  const editing = open && open !== "new" ? (planned.find((a) => a.id === open.id) ?? open) : undefined;

  const show = (next: AgendaEntry | "new" | null) => {
    setOpen(next);
    setError(null);
  };

  /** The slots that take up time on a day, for finding a free start. The one being edited doesn't count, and the running one counts from `now` for the time it has left. */
  const slotsOn = (day: ISODate, now: string) =>
    (agendaOf(day) ?? [])
      .filter((a) => a.id !== editing?.id && a.planItem.status === "planned")
      .map((a) => (a.id === runningId ? { ...a.planItem, startTime: now, durationMinutes: minutesLeft } : a.planItem));

  const save = async (input: SlotInput, run?: (slot: NewSlot) => void) => {
    setBusy(true);
    setError(null);
    const res = await reach(savePlanItem(input, editing?.id));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    show(null);
    if (res.repeatFailed) {
      toaster.show({ tone: "danger", title: "The slot is saved, but not its daily repeat.", body: "Open the slot and try Repeat again." });
      if (!run) return;
    }
    const on = input.planDate ?? date;
    setPicked(on);
    if (run) {
      run({ ...input, id: res.id });
      return;
    }
    const madeRoom = res.moved ? `${res.moved} ${res.moved === 1 ? "slot now starts" : "slots now start"} later to make room.` : "";
    if (!editing) playTimerSound("added");
    toaster.show({
      tone: "success",
      title: editing ? (input.kind === "break" ? "Break saved." : "Slot saved.") : `Added ${on === today ? "to today" : relativeDay(on, today).replace(/^tomorrow$/, "for tomorrow")}.`,
      body: madeRoom || (input.repeatDaily ? `${input.title}, repeats daily` : input.title),
    });
    // Saving a slot for the current time is easily taken for starting it, so its timer is offered.
    const retimed = !editing || (editing.planItem.status === "planned" && editing.planItem.startTime?.slice(0, 5) !== input.startTime);
    if (onStartNow && retimed && on === today && input.kind !== "break" && input.startTime && startsNow(input.startTime, timeToMinutes(localTime(new Date(serverClock.now()), timeZone))))
      setStartAsked({ ...input, id: res.id });
  };

  /** Where a break of `minutes` would go on the day on show, right now. */
  const placeFor = (minutes: number) => {
    const now = timeToMinutes(localTime(new Date(serverClock.now()), timeZone));
    return breakPlace(planned.map((a) => a.planItem), isToday && runningId ? { id: runningId, endsAt: now + minutesLeft } : null, minutes, isToday ? now : null);
  };
  const askBreak = () => {
    const place = placeFor(BREAK_STEP);
    setError(null);
    if (place) setBreakAt(place);
    else toaster.show({ tone: "info", title: "This day has no room left for a break." });
  };
  /** One tap on a length adds the break. Later slots move on to fit it in. */
  const addBreak = async (minutes: number, title: string) => {
    const place = placeFor(minutes);
    if (busy) return;
    if (!place) {
      setError(`This day has no room left for ${minutes} minutes. Try a shorter break.`);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await reach(savePlanItem({ kind: "break", title, planDate: date, startTime: place.startTime, durationMinutes: minutes }));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBreakAt(null);
    playTimerSound("added");
    setJustMoved(res.id);
    toaster.show({ tone: "success", title: `${minutes} min break added.`, body: `${title === "Break" ? "" : `${title}. `}${placeText(place)}.` });
  };

  /** "Start now": the current minute becomes the start time, and the timer runs. */
  const startNow = (input: Omit<SlotInput, "startTime">) => {
    if (!onStartNow) return;
    void save({ ...input, startTime: localTime(new Date(serverClock.now()), timeZone) }, onStartNow);
  };

  const remove = async () => {
    setConfirmDelete(false);
    const target = deleting ?? editing;
    setDeleting(null);
    if (!target) return;
    setBusy(true);
    const res = await reach(deletePlanItem(target.id));
    setBusy(false);
    if (!res.ok) {
      if (target === editing) setError(res.error);
      else toaster.show({ tone: "danger", title: res.error });
      return;
    }
    if (target === editing) show(null);
    toaster.show({ tone: "success", title: "Slot deleted.", body: target.title });
  };

  /** The slot as the form would save it, on `day`. */
  const inputOf = (a: AgendaEntry, day: ISODate): SlotInput => ({
    kind: a.planItem.kind === "revision" ? "session" : a.planItem.kind,
    title: a.planItem.title,
    note: a.planItem.note ?? undefined,
    planDate: day,
    startTime: a.planItem.startTime?.slice(0, 5) ?? null,
    durationMinutes: a.planItem.durationMinutes ?? DEFAULT_SLOT_MINUTES,
    subjectId: a.planItem.subjectId ?? null,
    topicId: a.planItem.topicId ?? null,
  });

  /** Saves a change made from the slot's row. */
  const quick = async (a: AgendaEntry, input: SlotInput, done?: string) => {
    setQuickBusy(a.id);
    const res = await reach(savePlanItem(input, a.id));
    setQuickBusy(null);
    if (!res.ok) {
      toaster.show({ tone: "danger", title: res.error });
      return false;
    }
    if (res.moved) toaster.show({ tone: "info", title: `${a.title} is longer now.`, body: `${res.moved} ${res.moved === 1 ? "slot now starts" : "slots now start"} later to make room.` });
    if (done) toaster.show({ tone: "success", title: done, body: a.title });
    return true;
  };

  /** A slot a step longer or shorter. Edits to a daily slot carry to its later days, as in the form. */
  const resize = (a: AgendaEntry, by: number) => {
    const now = a.planItem.durationMinutes ?? DEFAULT_SLOT_MINUTES;
    const next = Math.min(MAX_LENGTH, Math.max(stepOf(a).min, now + by));
    if (next === now) return;
    // Only said when there is a repeat to carry the change to: "false" would stop one that couldn't be loaded.
    void quick(a, { ...inputOf(a, date), durationMinutes: next, repeatDaily: a.planItem.repeatsDaily || undefined }).then((ok) => {
      const start = a.planItem.startTime;
      if (!ok || !start || next < now || a.kind === "break") return;
      const others = planned.filter((x) => x.id !== a.id && x.id !== runningId && x.planItem.status === "planned").map((x) => x.planItem);
      const hit = overlapping(others, start, next);
      if (hit && !overlapping(others, start, now)) toaster.show({ tone: "info", title: `${a.title} now runs into ${hit.title}.`, body: `${hit.title} starts at ${shortTime(hit.startTime!)}. Move it if you need the time.` });
    });
  };

  const goTo = (day: ISODate) => {
    setPicked(day);
    setPickMonth(null);
    show(null);
  };

  const closeCopy = () => {
    setCopying(null);
    setError(null);
  };
  const copy = async () => {
    if (!copyFrom || busy) return;
    const slots = agendaOf(copyFrom) ?? [];
    setBusy(true);
    setError(null);
    const res = await reach(copySchedule(copyFrom, date));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    closeCopy();
    playTimerSound("added");
    const undo = async () => {
      toaster.dismiss();
      const undone = await reach(undoCopy(res.ids));
      if (!undone.ok) toaster.show({ tone: "danger", title: undone.error });
      else if (undone.kept) toaster.show({ tone: "info", title: "Slots you already started stay." });
    };
    toaster.show({
      tone: "success",
      title: `Schedule copied to ${isToday ? "today" : onDay(date, today).replace(/^on /, "")}.`,
      body: `${slotsText(slots)} from ${onDay(copyFrom, today).replace(/^on /, "")}.`,
      action: res.ids.length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => void undo()}>
          Undo
        </Button>
      ),
    });
    emitBuddy("plan-copied", { target: section.current });
  };

  /** The day a slot is repeated from: its own, or the one picked in its edit form. */
  const repeatFrom = repeatDraft?.planDate ?? date;
  const nextDayName = (() => {
    const label = relativeDay(addDays(repeatFrom, 1), today);
    return label === "tomorrow" ? label : label.replace(/^on /, "");
  })();
  const closeRepeat = () => {
    setRepeating(null);
    setRepeatDraft(null);
    setRepeatError(null);
  };
  /** Saves a slot's repeat from its Repeat sheet, which stays open with the error if it fails. */
  const saveRepeat = async (a: AgendaEntry, input: SlotInput, id: string | undefined, done: string) => {
    setQuickBusy(a.id);
    setRepeatError(null);
    const res = await reach(savePlanItem(input, id));
    setQuickBusy(null);
    if (!res.ok) {
      setRepeatError(res.error);
      return;
    }
    if (res.repeatFailed) {
      setRepeatError("That didn\u2019t save. Check your connection and try again.");
      return;
    }
    closeRepeat();
    toaster.show({ tone: "success", title: done, body: a.title });
  };
  /** A copy of the slot, with what its edit form has changed so far, on the next day: at the same time if that is free there, otherwise the next free time after it. */
  const repeatNextDay = (a: AgendaEntry) => {
    const input = { ...(repeatDraft ?? { ...inputOf(a, date), mandatory: a.planItem.mandatory }), planDate: addDays(repeatFrom, 1), repeatDaily: false };
    const minutes = input.durationMinutes ?? DEFAULT_SLOT_MINUTES;
    const there = (agendaOf(input.planDate) ?? []).filter((x) => x.planItem.status === "planned").map((x) => x.planItem);
    if (input.startTime && overlapping(there, input.startTime, minutes)) input.startTime = nextFreeStart(there, minutes, timeToMinutes(input.startTime)) ?? input.startTime;
    void saveRepeat(a, input, undefined, `Repeated for ${nextDayName}${input.startTime ? `, ${shortTime(input.startTime)}` : ""}.`);
  };
  // Of the slot as it is saved. Changes in an open edit form reach the other days when they are saved.
  const repeatDaily = (a: AgendaEntry, on: boolean) =>
    void saveRepeat(a, { ...inputOf(a, date), repeatDaily: on }, a.id, on ? "Repeats every day." : "Stopped repeating.");

  // Breaks are rest, not study, so nothing about them goes in the counts or the total.
  const study = agenda.filter((a) => a.kind !== "break");
  const done = study.filter((a) => a.status === "done").length;
  const total = study.reduce((n, a) => n + (a.planItem.durationMinutes ?? 0), 0);
  const stateOf = (a: AgendaEntry) => {
    if (isPast) return a.id === runningId ? "now" : a.planItem.status === "planned" ? "missed" : a.planItem.status;
    // Only today's next slot, and its mandatory ones, can be started.
    if (!isToday) return a.status === "next" || a.status === "now" ? "planned" : a.status;
    return a.id === runningId ? "now" : a.status === "now" && !runningId ? "next" : a.status;
  };
  return (
    <section ref={section} aria-label="Schedule" className="st-card st-schedule">
      <div className="st-schedule-top">
        <div className="st-schedule-head">
          <h2 className="st-card-title">{isToday ? "Today\u2019s Schedule" : date === dayBefore ? "Yesterday\u2019s Schedule" : "Schedule"}</h2>
          <div className="st-schedule-tools">
            {!isPast && (planned.length > 0 || routine) && (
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
            {!isPast && (
              <>
                <button type="button" className="st-btn st-btn-h8 st-btn-rest" aria-haspopup="dialog" disabled={!isReady} onClick={askBreak}>
                  <Icon name="coffee" size={14} />
                  <span>Add break</span>
                </button>
                <button type="button" className="st-btn st-btn-tint st-btn-h8" aria-haspopup="dialog" disabled={!isReady} onClick={() => show("new")}>
                  <Icon name="plus" size={14} />
                  <span>Add slot</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="st-days">
          <div className="st-daynav" role="group" aria-label="Day on show">
            <button type="button" className="st-daynav-arrow is-back" aria-label={`Previous day, ${dayLabel(addDays(date, -1), today)}`} onClick={() => goTo(addDays(date, -1))}>
              <Icon name="chevron" size={18} />
            </button>
            <button type="button" className="st-daynav-day" aria-haspopup="dialog" title="Pick a day" onClick={() => setPickMonth(monthOf(date))}>
              <Icon name="calendar" size={14} />
              <span aria-live="polite">
                <strong>{Math.abs(daysBetween(today, date)) <= 1 ? dayLabel(date, today) : dateText(date, today)}</strong>
              </span>
              <span className="sr-only">. Pick another day</span>
            </button>
            <button
              type="button"
              className="st-daynav-arrow"
              aria-label={date < lastDay ? `Next day, ${dayLabel(addDays(date, 1), today)}` : "Next day"}
              disabled={date >= lastDay}
              onClick={() => goTo(addDays(date, 1))}
            >
              <Icon name="chevron" size={18} />
            </button>
          </div>
          {!isToday && (
            <button type="button" className="st-btn st-btn-h8 st-btn-quiet" onClick={() => goTo(today)}>
              <span>
                <span className="st-days-back">Back to </span>today
              </span>
            </button>
          )}
        </div>

        <Modal
          open={!!pickMonth}
          title="Go to a day"
          description={`Days with a dot have slots. You can plan up to ${PLAN_REACH} days ahead.`}
          size="sm"
          onClose={() => setPickMonth(null)}
        >
          {pickMonth && (
            <DayGrid
              month={pickMonth}
              loaded={months[pickMonth]}
              today={today}
              selected={date}
              slotsOn={(d) => agendaOf(d)?.length ?? 0}
              last={lastDay}
              onMonth={setPickMonth}
              onPick={goTo}
              onRetry={retry}
            />
          )}
        </Modal>

        <Modal
          open={!!copying}
          title="Copy a schedule"
          description={`Pick the day to copy. Its slots go to ${onDay(date, today).replace(/^on /, "")} at the same times.`}
          size="lg"
          onClose={closeCopy}
        >
          {copying && (
            <CopySchedule from={copyFrom} agenda={copyFrom ? agendaOf(copyFrom) : null} to={date} today={today} busy={busy} error={error} onCopy={() => void copy()} onClose={closeCopy}>
              <DayGrid
                month={copying.month}
                loaded={months[copying.month]}
                today={today}
                selected={copyFrom}
                slotsOn={(d) => (d === date ? 0 : (agendaOf(d)?.length ?? 0))}
                last={lastDay}
                plannedOnly
                onMonth={(m) => setCopying({ month: m, from: copyFrom })}
                onPick={(d) => setCopying({ month: copying.month, from: d })}
                onRetry={retry}
              />
            </CopySchedule>
          )}
        </Modal>

        <Modal
          open={!!open}
          title={editing ? editing.title : "Add a slot"}
          size="md"
          description={
            editing
              ? editing.kind === "break"
                ? "Change how long it is or when it starts."
                : "Change what it covers, how long it runs or when it starts."
              : "Pick what to study. The rest is filled in, and you can change it."
          }
          onClose={() => show(null)}
        >
          {open && (
            <>
              {editing && <SlotHistory slotId={editing.id} version={`${editing.status}|${editing.time}|${runningId === editing.id}`} />}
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
                onRepeat={
                  editing
                    ? (draft) => {
                        setRepeatDraft(draft);
                        setRepeating(editing);
                      }
                    : undefined
                }
                onCancel={() => show(null)}
              />
            </>
          )}
        </Modal>

        <AddBreak place={breakAt && placeText(breakAt)} busy={busy} error={error} onAdd={(m, title) => void addBreak(m, title)} onClose={() => setBreakAt(null)} />

        {!isReady ? (
          months[monthOf(date)]?.error ? (
            <EmptyState
              icon="alert"
              title={"This day didn\u2019t load"}
              body="Check your connection and try again."
              action={
                <Button size="sm" variant="soft" icon="restart" onClick={retry}>
                  Try again
                </Button>
              }
            />
          ) : (
            <Skeleton lines={3} label="Loading the schedule" className="st-schedule-loading" />
          )
        ) : agenda.length ? (
          <ol className={`st-timeline${sortable ? " is-sortable" : ""}${drag ? " is-sorting" : ""}`} ref={list}>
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
                  className={`st-slot is-${state}${a.kind === "break" ? " is-rest" : ""}${lifted ? " is-dragging" : ""}${lifted && settling ? " is-settling" : ""}${lit ? " is-moved" : ""}${toolsFor === a.id ? " is-open" : ""}`}
                  style={drag ? { transform: `translateY(${shiftOf(drag, i)}px)` } : undefined}
                  onPointerDown={(e) => pressRow(e, a.id)}
                  onAnimationEnd={lit ? () => setJustMoved(null) : undefined}
                >
                  {sortable && (
                    <button
                      type="button"
                      className="st-slot-grip"
                      aria-label={`Move ${a.title}. Use the up and down arrow keys`}
                      onKeyDown={(e) => nudge(e, a, i)}
                    >
                      <Icon name="grip" size={16} />
                    </button>
                  )}
                  <span className="st-slot-time" title={a.planItem.startedAt && a.time && shownTime(a) !== a.time ? `Planned for ${a.time}` : undefined}>
                    {shownTime(preview[at] ?? a)}
                  </span>
                  <div className="st-slot-rail">
                    {at > 0 && <span aria-hidden="true" className={prev === "done" ? "st-rail-up is-lit" : "st-rail-up"} />}
                    {at < agenda.length - 1 && (
                      <span aria-hidden="true" className={state === "done" ? "st-rail-down is-lit" : "st-rail-down"} />
                    )}
                    <span className="st-slot-node">
                      {state === "done" && <Icon name="check" size={12} />}
                      {state === "now" && <span className="st-slot-pulse st-live-pulse" />}
                      {a.kind === "break" && state !== "done" && state !== "now" && <Icon name="coffee" size={12} />}
                    </span>
                  </div>
                  <div className="st-slot-row">
                    <div className="st-slot-name">
                      {isPast ? (
                        <span className="st-slot-title">
                          {a.title}
                          {state === "done" && <span className="sr-only">, done</span>}
                        </span>
                      ) : (
                        <button type="button" className="st-slot-title" onClick={(e) => (e.detail === 0 || !swallowClick.current) && show(a)}>
                          {a.title}
                          <span className="sr-only">
                            {state === "done" ? ", done" : state === "now" ? (onBreak ? ", on a break" : ", in focus") : state === "skipped" ? ", skipped" : ""}. Edit
                          </span>
                        </button>
                      )}
                      {a.planItem.mandatory && <span className="st-slot-must">Mandatory</span>}
                      {a.planItem.repeatsDaily && (
                        <span className="st-slot-daily" title="Repeats daily">
                          <Icon name="repeat" size={14} />
                          <span className="sr-only">Repeats daily</span>
                        </span>
                      )}
                    </div>
                    {!isPast && state !== "now" && a.planItem.status === "planned" && (
                      <button
                        type="button"
                        className="st-slot-more"
                        aria-expanded={toolsFor === a.id}
                        aria-label={`${formatMinutes(minutes ?? DEFAULT_SLOT_MINUTES)}. Change length, repeat or delete ${a.title}`}
                        onClick={() => setToolsFor((id) => (id === a.id ? null : a.id))}
                      >
                        {shortMinutes(minutes ?? DEFAULT_SLOT_MINUTES)}
                        <Icon name="more" size={16} />
                      </button>
                    )}
                    {!isPast && state !== "now" && a.planItem.status === "planned" && (
                      <SlotQuick
                        slot={a}
                        minutes={minutes ?? DEFAULT_SLOT_MINUTES}
                        locked={isToday && !!a.planItem.mandatory}
                        busy={quickBusy === a.id}
                        onResize={(by) => resize(a, by)}
                        onRepeat={() => setRepeating(a)}
                        onDelete={() => setDeleting(a)}
                      />
                    )}
                    {state === "now" ? (
                      <span className={onBreak ? "st-slot-pill is-rest" : "st-slot-pill"}>{onBreak ? "On a break" : "In focus"}</span>
                    ) : !runningId && (state === "next" || (isToday && state === "planned" && a.planItem.mandatory)) ? (
                      // Nothing can start while the timer runs, so then no row offers it. A mandatory slot can be started out of turn, so an earlier optional one never holds it up.
                      <button type="button" className={`st-btn st-btn-h7 ${state === "next" ? "st-btn-primary" : "st-btn-tint"}`} onClick={() => onStart(a)}>
                        Start
                      </button>
                    ) : state === "skipped" ? (
                      <span className="st-meta">Skipped</span>
                    ) : state === "missed" ? (
                      <span className="st-meta">Not done</span>
                    ) : (
                      minutes != null && (isPast || a.planItem.status !== "planned") && <span className="st-meta">{shortMinutes(minutes)}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : isPast ? (
          <EmptyState icon="calendar" title={`Nothing was planned ${onDay(date, today)}`} body="Slots you plan for a day stay here to look back on later." />
        ) : (
          <EmptyState
            icon="calendar"
            title={`Nothing planned for ${onDay(date, today).replace(/^on /, "")}`}
            body={
              nothingToCopy
                ? isToday
                  ? "Add a study slot and it lines up here, ready to start."
                  : "Add a study slot to plan ahead."
                : "Add a study slot, or copy the schedule of another day."
            }
            action={
              <div className="st-empty-actions">
                <Button size="sm" variant="soft" icon="plus" onClick={() => show("new")}>
                  Add slot
                </Button>
                {!nothingToCopy && (
                  <Button
                    size="sm"
                    variant="soft"
                    icon="copy"
                    aria-haspopup="dialog"
                    disabled={!month && !months[monthOf(date)]?.error}
                    onClick={() => {
                      setError(null);
                      setCopying({ month: monthOf(firstSource ?? date), from: firstSource });
                    }}
                  >
                    Copy a schedule
                  </Button>
                )}
              </div>
            }
          />
        )}
      </div>

      <div className="st-schedule-foot">
        <span className={drag ? "st-sort-hint" : undefined}>
          {drag
            ? `Drop at ${drag.to + 1} of ${agenda.length}${preview[drag.to]?.time && !preview[drag.to].planItem.startedAt ? `, starts ${preview[drag.to].time}` : ""}`
            : study.length
            ? `${done} of ${study.length} slots completed · ${total ? `${formatMinutes(total)} total` : "no durations set"}`
            : agenda.length ? "No study slots yet" : isReady ? (isPast ? "No slots" : "No slots yet") : ""}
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
        nextDaySlots={(agendaOf(addDays(date, 1)) ?? []).filter((a) => a.planItem.status === "planned" && !a.planItem.repeatsDaily).length}
        routine={routine}
        onClose={() => setRepeatOpen(false)}
        onRepeated={(d) => d <= lastDay && setPicked(d)}
      />

      <SlotRepeat
        key={repeating?.id ?? "none"}
        slot={repeating}
        nextDay={nextDayName}
        busy={!!repeating && quickBusy === repeating.id}
        error={repeatError}
        onNextDay={repeatNextDay}
        onDaily={(a) => repeatDaily(a, true)}
        onStopDaily={(a) => repeatDaily(a, false)}
        onClose={closeRepeat}
      />

      <ScheduleHistory
        open={historyOpen}
        day={date}
        today={today}
        version={planned.map((a) => `${a.id}:${a.status}:${a.time}`).join(",") + `|${runningId ?? ""}|${onBreak}`}
        onClose={() => setHistoryOpen(false)}
      />

      <Dialog
        open={!!startAsked && !!onStartNow}
        title={`Start ${startAsked?.title} now?`}
        body={`It\u2019s on your schedule for ${startAsked?.startTime ? shortTime(startAsked.startTime) : "now"}, but its timer isn\u2019t running yet.`}
        cancelLabel="Not yet"
        confirmLabel="Start now"
        onCancel={() => setStartAsked(null)}
        onConfirm={() => {
          if (startAsked) onStartNow?.(startAsked);
          setStartAsked(null);
        }}
      />

      <Dialog
        open={confirmDelete || !!deleting}
        title={deleting ? `Delete \u201c${deleting.title}\u201d?` : "Delete this slot?"}
        body={`${(deleting ?? editing)?.planItem.repeatsDaily ? "Only this day\u2019s slot goes; it still repeats on the other days. " : ""}Focus time you already logged stays.`}
        cancelLabel="Keep it"
        confirmLabel="Delete slot"
        tone="danger"
        onCancel={() => {
          setConfirmDelete(false);
          setDeleting(null);
        }}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
