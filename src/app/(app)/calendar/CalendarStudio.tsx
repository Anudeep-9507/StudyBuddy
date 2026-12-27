"use client";

import { useAimWords } from "@/components/shell/useAimWords";
import { cx } from "@/lib/cx";
import { cap } from "@/lib/aim-words";
import { Check, ChevronLeft, ChevronRight, CircleAlert, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { RevisionCheck } from "@/components/study-loop/RevisionCheck";
import { useToaster } from "@/components/study-loop/Toaster";
import { useEmptyPage } from "@/components/buddy/useEmptyPage";
import { Button, Dialog, EmptyState, Modal, Select } from "@/components/ui";
import {
  dayTitle,
  entryTone,
  ladderLabel,
  monthCells,
  monthOf,
  monthTitle,
  repLabel,
  sharedLadder,
  shiftMonth,
  shortDay,
  type CalendarEntry,
} from "@/lib/study-loop/calendar";
import { relativeDay } from "@/lib/study-loop/dates";
import { reach } from "@/lib/study-loop/reach";
import { nextAfterToday } from "@/lib/study-loop/revision-table";
import { completeRevision } from "@/lib/study-loop/server/actions";
import { removeRevision, scheduleRevisions } from "@/lib/study-loop/server/calendar-actions";
import type { CalendarData } from "@/lib/study-loop/server/calendar";
import { AddRevision } from "./AddRevision";
import "./calendar-studio.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Subject dots, in the Stitch order: brand, streak, sky, success. */
const DOTS = ["st-dot-brand", "st-dot-streak", "st-dot-sky", "st-dot-success"];

/** Overdue revisions listed before "Show all". */
const OVERDUE_SHOWN = 4;

/** How far a finger goes sideways over the days before the month turns. */
const SWIPE_PX = 48;

/** Calendar (Stitch "StudyBuddy — Calendar"): the revision rounds on a month grid, with the selected day beside it. */
export function CalendarStudio({ data }: { data: CalendarData }) {
  const { today, subjects } = data;
  const toaster = useToaster();
  const w = useAimWords();

  const ladderOf = useMemo(() => {
    const map = new Map(subjects.map((s) => [s.id, s.ladder]));
    return (id: string | null) => (id && map.get(id)) || [];
  }, [subjects]);

  const [entries, setEntries] = useState<CalendarEntry[]>(data.entries);
  const [synced, setSynced] = useState(data.entries);
  if (synced !== data.entries) {
    // A server refresh brought new rows: take them.
    setSynced(data.entries);
    setEntries(data.entries);
  }

  useEmptyPage("calendar", !entries.length);
  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState(today);
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [allOverdue, setAllOverdue] = useState(false);
  /** The Add revision modal. */
  const [adding, setAdding] = useState(false);
  /** A revision waiting for its yes before it is marked revised or taken off the calendar. */
  const [asking, setAsking] = useState<{ kind: "mark" | "remove"; entry: CalendarEntry } | null>(null);
  const [busy, setBusy] = useState(false);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const dotOf = useMemo(() => {
    const map = new Map(subjects.map((s, i) => [s.id, DOTS[i % DOTS.length]]));
    return (id: string | null) => (id && map.get(id)) || DOTS[0];
  }, [subjects]);

  const visible = useMemo(
    () => entries.filter((e) => subjectFilter === "all" || e.subjectId === subjectFilter),
    [entries, subjectFilter],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const e of visible) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [visible]);

  /** Named in the header only when it holds for every subject on show. */
  const ladder = sharedLadder(subjectFilter === "all" ? subjects : subjects.filter((s) => s.id === subjectFilter));
  const dueToday = entries.filter((e) => !e.done && e.date === today).length;
  const overdue = visible.filter((e) => entryTone(e, today) === "overdue");
  const dayEntries = byDay.get(selected) ?? [];

  /** What an empty day says: how the days around it look, so it is never a dead end. */
  const subjectName = subjects.find((s) => s.id === subjectFilter)?.name;
  const comingUp = visible.filter((e) => !e.done && e.date > selected && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const emptyDay =
    selected < today
      ? `What you ${w.review.verb} stays on the day you did it.`
      : comingUp
        ? `${selected === today ? "Your next one is" : "The next one after it is"} ${comingUp.topic}, ${relativeDay(comingUp.date, today)}.`
        : `Add ${w.topic.many} to bring them back on this day.`;

  /** When the topic comes back once this round is revised, or null after its last one. */
  const nextOn = (e: CalendarEntry) => {
    const next = entries.find((x) => x.topicId === e.topicId && x.round === e.round + 1 && !x.done);
    return next ? nextAfterToday(e.date, next.date, today) : null;
  };

  const markRevised = async (e: CalendarEntry) => {
    if (e.done || busy) return;
    setBusy(true);
    setEntries((all) => all.map((x) => (x.id === e.id ? { ...x, done: true, date: today } : x)));
    const res = await reach(completeRevision(e.id, "got_it"));
    setBusy(false);
    if (!res.ok) {
      setEntries((all) => all.map((x) => (x.id === e.id ? e : x)));
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    toaster.show({
      tone: "success",
      title: `${e.topic} ${w.review.done}`,
      body: res.nextDueOn ? `Rep ${res.nextRound} is on ${shortDay(res.nextDueOn)}.` : `That was the last rep for this ${w.topic.one}.`,
    });
  };

  const remove = async (e: CalendarEntry) => {
    if (busy) return;
    setBusy(true);
    setEntries((all) => all.filter((x) => x.id !== e.id));
    const res = await reach(removeRevision(e.id));
    setBusy(false);
    if (!res.ok) {
      setEntries((all) => (all.some((x) => x.id === e.id) ? all : [...all, e]));
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    const undo = async () => {
      toaster.dismiss();
      const back = await reach(scheduleRevisions({ subjectId: e.subjectId, topicIds: [e.topicId], round: e.round, date: e.date }));
      if (!back.ok) toaster.show({ tone: "danger", title: back.error });
    };
    toaster.show({
      tone: "success",
      title: `${e.topic} removed from ${shortDay(e.date)}`,
      action: (
        <Button size="sm" variant="ghost" onClick={() => void undo()}>
          Undo
        </Button>
      ),
    });
  };

  const jumpToday = () => {
    setMonth(monthOf(today));
    setSelected(today);
  };

  const addButton = (
    <Button size="sm" variant="soft" icon="plus" className="stc-add-open" aria-haspopup="dialog" onClick={() => setAdding(true)}>
      Add {w.review.one}
    </Button>
  );

  const item = (e: CalendarEntry) => (
    <div key={e.id} className={`stc-item${e.done ? " is-done" : ""}`}>
      <div className="stc-item-text">
        <div className="stc-item-meta">
          <span className={`st-dot ${dotOf(e.subjectId)}`} aria-hidden="true" />
          <span>
            {e.subject ?? cap(w.topic.one)} &middot; {repLabel(e.round, ladderOf(e.subjectId))}
          </span>
        </div>
        <span className="stc-item-topic">{e.topic}</span>
        {entryTone(e, today) === "overdue" && (
          <span className="stc-item-late">
            <CircleAlert size={14} aria-hidden="true" />
            Was due {shortDay(e.date)}
          </span>
        )}
      </div>
      <div className="stc-item-actions">
        {!e.done && (
          <button type="button" className="stc-check stc-remove" aria-label={`Remove ${e.topic} from ${shortDay(e.date)}`} title="Remove" aria-haspopup="dialog" onClick={() => setAsking({ kind: "remove", entry: e })}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className={`stc-check${e.done ? " is-done" : ""}`}
          aria-label={e.done ? cap(w.review.done) : `Mark as ${w.review.done}`}
          aria-disabled={e.done || undefined}
          onClick={() => !e.done && setAsking({ kind: "mark", entry: e })}
        >
          <Check size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <main id="main" className="st-main st-calendar">
        <div className="stc-head">
          <div className="stc-head-title">
            <h1 className="stc-h1">{w.review.page} Calendar</h1>
            <span className="stc-due-pill">
              <span className="st-dot st-dot-streak" aria-hidden="true" />
              <span>
                {dueToday} due today
                {ladder && <span className="stc-ladder"> &middot; {ladderLabel(ladder)} revisions</span>}
              </span>
            </span>
            {overdue.length > 0 && (
              <button type="button" className="stc-late-pill" title="Show overdue revisions" onClick={jumpToday}>
                <CircleAlert size={14} aria-hidden="true" />
                {overdue.length} overdue
              </button>
            )}
          </div>
          <div className="stc-head-tools">
            <Select
              className="stc-filter"
              aria-label={`Filter by ${w.subject.one}`}
              value={subjectFilter}
              options={[{ value: "all", label: `All ${cap(w.subject.many)}` }, ...subjects.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={setSubjectFilter}
            />
            <button type="button" className={cx("stc-today-btn", selected === today && month === monthOf(today) && "is-here")} onClick={jumpToday}>
              Today ({shortDay(today)})
            </button>
          </div>
        </div>

        <div className="stc-grid">
          <section aria-label="Monthly revision calendar" className="stc-month">
            <div className="stc-toolbar">
              <div className="stc-month-nav">
                <button type="button" className="stc-nav-btn" aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <h2 className="stc-month-title" aria-live="polite">
                  {monthTitle(month)}
                </h2>
                <button type="button" className="stc-nav-btn" aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="stc-legend">
                <span>
                  <span className="st-dot st-dot-lg st-dot-danger" aria-hidden="true" />
                  Overdue
                </span>
                <span>
                  <span className="st-dot st-dot-lg st-dot-success" aria-hidden="true" />
                  Revised
                </span>
                <span>
                  <span className="st-dot st-dot-lg st-dot-streak" aria-hidden="true" />
                  Due today
                </span>
                <span>
                  <span className="st-dot st-dot-lg st-dot-brand" aria-hidden="true" />
                  Upcoming
                </span>
              </div>
            </div>

            <div className="stc-weekdays" aria-hidden="true">
              {WEEKDAYS.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div
              className="stc-days"
              // A sideways swipe turns the month.
              onTouchStart={(e) => {
                swipe.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
              }}
              onTouchEnd={(e) => {
                const from = swipe.current;
                swipe.current = null;
                if (!from) return;
                const dx = e.changedTouches[0].clientX - from.x;
                if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(e.changedTouches[0].clientY - from.y)) setMonth((m) => shiftMonth(m, dx < 0 ? 1 : -1));
              }}
            >
              {monthCells(month).map((d, i) => {
                if (!d) return <div key={`pad-${i}`} className="stc-day stc-day-pad" />;
                const day = byDay.get(d) ?? [];
                const isLate = (e: CalendarEntry) => entryTone(e, today) === "overdue";
                // Overdue ones first, so they never hide behind "+1 more".
                const list = [...day.filter(isLate), ...day.filter((e) => !isLate(e))];
                const late = list.filter(isLate).length;
                const isToday = d === today;
                const isSelected = d === selected;
                return (
                  <button
                    key={d}
                    type="button"
                    className={`stc-day${isSelected ? " is-selected" : isToday ? " is-today" : ""}`}
                    aria-pressed={isSelected}
                    aria-label={`${dayTitle(d)}${isToday ? ", today" : ""}, ${list.length} ${list.length === 1 ? w.review.one : w.review.many}${late ? `, ${late} overdue` : ""}`}
                    onClick={() => setSelected(d)}
                  >
                    <span className="stc-day-head">
                      <span className={`stc-day-num${isToday ? " is-today" : isSelected ? " is-selected" : ""}`}>{Number(d.slice(8))}</span>
                      {list.length > 0 && <span className="stc-day-count">{list.length}</span>}
                    </span>
                    <span className="stc-chips">
                      {list.slice(0, 2).map((e) => (
                        <span key={e.id} className={`stc-chip stc-chip-${entryTone(e, today)}`}>
                          {e.topic}
                        </span>
                      ))}
                      {list.length > 2 && <span className="stc-more">+{list.length - 2} more</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <aside aria-label="Selected day revisions" className="stc-aside">
            <div className="stc-aside-head">
              <div>
                <span className="stc-eyebrow">{selected === today ? "Today" : "Scheduled"}</span>
                <h2 className="stc-aside-title">{dayTitle(selected)}</h2>
              </div>
              <span className="stc-count-pill">
                {dayEntries.length} {dayEntries.length === 1 ? w.review.one : w.review.many}
              </span>
            </div>

            <div className="stc-items">
              {dayEntries.length === 0 ? (
                subjects.length === 0 ? (
                  <EmptyState
                    title={`No ${w.subject.many} yet`}
                    body={`Add ${w.subject.a} ${w.subject.one} and its ${w.topic.many} in ${w.plan}, then schedule them here.`}
                    action={
                      <Link href="/syllabus" className="st-btn st-btn-tint st-btn-h9">
                        Open {w.plan}
                      </Link>
                    }
                  />
                ) : (
                  <EmptyState
                    icon="calendar"
                    title={`${selected < today ? `Nothing ${w.review.done}` : `Nothing to ${w.review.verb}`}${subjectName ? ` in ${subjectName}` : ""} ${selected === today ? "today" : `on ${shortDay(selected)}`}`}
                    body={emptyDay}
                    action={addButton}
                  />
                )
              ) : (
                dayEntries.map(item)
              )}
            </div>

            {dayEntries.length > 0 && subjects.length > 0 && addButton}

            {selected === today && overdue.length > 0 && (
              <section className="stc-overdue" aria-labelledby="stc-overdue-title">
                <div className="stc-overdue-head">
                  <h3 id="stc-overdue-title" className="stc-overdue-title">
                    Overdue
                  </h3>
                  <span className="stc-count-pill">
                    {overdue.length} {overdue.length === 1 ? w.review.one : w.review.many}
                  </span>
                </div>
                <div className="stc-items">{(allOverdue ? overdue : overdue.slice(0, OVERDUE_SHOWN)).map(item)}</div>
                {overdue.length > OVERDUE_SHOWN && !allOverdue && (
                  <Button size="sm" variant="ghost" className="stc-show-all" onClick={() => setAllOverdue(true)}>
                    Show all {overdue.length}
                  </Button>
                )}
              </section>
            )}
          </aside>
        </div>

        <Modal
          open={adding}
          title={`Add ${w.review.one}`}
          description={`Pick the ${w.topic.many} to ${w.review.verb} on ${dayTitle(selected)}.`}
          onClose={() => setAdding(false)}
        >
          <AddRevision
            data={data}
            entries={entries}
            date={selected}
            initialSubjectId={subjectFilter !== "all" ? subjectFilter : (subjects[0]?.id ?? "")}
            onClose={() => setAdding(false)}
          />
        </Modal>
      </main>

      {asking?.kind === "mark" && (
        <RevisionCheck
          topic={asking.entry.topic}
          subject={asking.entry.subject}
          round={asking.entry.round}
          rounds={asking.entry.totalRounds}
          nextOn={nextOn(asking.entry)}
          today={today}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            void markRevised(asking.entry);
            setAsking(null);
          }}
        />
      )}
      <Dialog
        open={asking?.kind === "remove"}
        title={`Remove ${asking?.entry.topic} from ${asking ? shortDay(asking.entry.date) : "this day"}?`}
        body={`Only this ${w.review.one} goes. The ${w.topic.one} and its other ${w.review.many} stay.`}
        cancelLabel={`Keep ${w.review.one}`}
        confirmLabel={`Remove ${w.review.one}`}
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) void remove(asking.entry);
          setAsking(null);
        }}
      />
    </>
  );
}
