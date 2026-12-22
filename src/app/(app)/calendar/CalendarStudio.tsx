"use client";

import { Check, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, EmptyState, Modal, Select } from "@/components/ui";
import {
  dayTitle,
  entryTone,
  ladderLabel,
  monthCells,
  monthOf,
  monthTitle,
  repLabel,
  shiftMonth,
  shortDay,
  type CalendarEntry,
} from "@/lib/study-loop/calendar";
import { completeRevision } from "@/lib/study-loop/server/actions";
import { removeRevision, scheduleRevisions } from "@/lib/study-loop/server/calendar-actions";
import type { CalendarData } from "@/lib/study-loop/server/calendar";
import { AddRevision } from "./AddRevision";
import "./calendar-studio.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Subject dots, in the Stitch order: brand, streak, sky, success. */
const DOTS = ["st-dot-brand", "st-dot-streak", "st-dot-sky", "st-dot-success"];

/** Calendar (Stitch "StudyBuddy — Calendar"): the revision rounds on a month grid, with the selected day beside it. */
export function CalendarStudio({ data }: { data: CalendarData }) {
  const { today, ladder, subjects } = data;
  const toaster = useToaster();

  const [entries, setEntries] = useState<CalendarEntry[]>(data.entries);
  const [synced, setSynced] = useState(data.entries);
  if (synced !== data.entries) {
    // A server refresh brought new rows: take them.
    setSynced(data.entries);
    setEntries(data.entries);
  }

  const [month, setMonth] = useState(monthOf(today));
  const [selected, setSelected] = useState(today);
  const [subjectFilter, setSubjectFilter] = useState("all");
  /** The Add revision modal. */
  const [adding, setAdding] = useState(false);
  /** A revision waiting for its yes before it is marked revised or taken off the calendar. */
  const [asking, setAsking] = useState<{ kind: "mark" | "remove"; entry: CalendarEntry } | null>(null);
  const [busy, setBusy] = useState(false);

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

  const dueToday = entries.filter((e) => !e.done && e.date === today).length;
  const dayEntries = byDay.get(selected) ?? [];

  const markRevised = async (e: CalendarEntry) => {
    if (e.done || busy) return;
    setBusy(true);
    setEntries((all) => all.map((x) => (x.id === e.id ? { ...x, done: true, date: today } : x)));
    const res = await completeRevision(e.id, "got_it");
    setBusy(false);
    if (!res.ok) {
      setEntries((all) => all.map((x) => (x.id === e.id ? e : x)));
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    toaster.show({
      tone: "success",
      title: `${e.topic} revised`,
      body: res.nextDueOn ? `Rep ${res.nextRound} is on ${shortDay(res.nextDueOn)}.` : "That was the last rep for this topic.",
    });
  };

  const remove = async (e: CalendarEntry) => {
    if (busy) return;
    setBusy(true);
    setEntries((all) => all.filter((x) => x.id !== e.id));
    const res = await removeRevision(e.id);
    setBusy(false);
    if (!res.ok) {
      setEntries((all) => (all.some((x) => x.id === e.id) ? all : [...all, e]));
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    const undo = async () => {
      toaster.dismiss();
      const back = await scheduleRevisions({ subjectId: e.subjectId, topicIds: [e.topicId], round: e.round, date: e.date });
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
      Add revision
    </Button>
  );

  return (
    <>
      <main id="main" className="st-main st-calendar">
        <div className="stc-head">
          <div className="stc-head-title">
            <h1 className="stc-h1">Revision Calendar</h1>
            <span className="stc-due-pill">
              <span className="st-dot st-dot-streak" aria-hidden="true" />
              {dueToday} due today &middot; {ladderLabel(ladder)} revisions
            </span>
          </div>
          <div className="stc-head-tools">
            <Select
              className="stc-filter"
              aria-label="Filter by subject"
              value={subjectFilter}
              options={[{ value: "all", label: "All Subjects" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))]}
              onChange={setSubjectFilter}
            />
            <button type="button" className="stc-today-btn" onClick={jumpToday}>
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

            <div className="stc-days">
              {monthCells(month).map((d, i) => {
                if (!d) return <div key={`pad-${i}`} className="stc-day stc-day-pad" />;
                const list = byDay.get(d) ?? [];
                const isToday = d === today;
                const isSelected = d === selected;
                return (
                  <button
                    key={d}
                    type="button"
                    className={`stc-day${isSelected ? " is-selected" : isToday ? " is-today" : ""}`}
                    aria-pressed={isSelected}
                    aria-label={`${dayTitle(d)}${isToday ? ", today" : ""}, ${list.length} ${list.length === 1 ? "revision" : "revisions"}`}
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
                {dayEntries.length} {dayEntries.length === 1 ? "revision" : "revisions"}
              </span>
            </div>

            <div className="stc-items">
              {dayEntries.length === 0 ? (
                subjects.length === 0 ? (
                  <EmptyState
                    title="No subjects yet"
                    body="Add a subject and its topics in Syllabus, then schedule them here."
                    action={
                      <Link href="/syllabus" className="st-btn st-btn-tint st-btn-h9">
                        Open Syllabus
                      </Link>
                    }
                  />
                ) : (
                  <EmptyState
                    icon="calendar"
                    title={`Nothing to revise on ${shortDay(selected)}`}
                    body="Add topics to bring them back on this day."
                    action={addButton}
                  />
                )
              ) : (
                dayEntries.map((e) => (
                  <div key={e.id} className={`stc-item${e.done ? " is-done" : ""}`}>
                    <div className="stc-item-text">
                      <div className="stc-item-meta">
                        <span className={`st-dot ${dotOf(e.subjectId)}`} aria-hidden="true" />
                        <span>
                          {e.subject ?? "Topic"} &middot; {repLabel(e.round, ladder)}
                        </span>
                      </div>
                      <span className="stc-item-topic">{e.topic}</span>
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
                        aria-label={e.done ? "Revised" : "Mark as revised"}
                        aria-disabled={e.done || undefined}
                        onClick={() => !e.done && setAsking({ kind: "mark", entry: e })}
                      >
                        <Check size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {dayEntries.length > 0 && subjects.length > 0 && addButton}
          </aside>
        </div>

        <Modal
          open={adding}
          title="Add revision"
          description={`Pick the topics to revise on ${dayTitle(selected)}.`}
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

      <Dialog
        open={asking?.kind === "mark"}
        title={`Mark ${asking?.entry.topic} as revised?`}
        body="It counts as revised today."
        cancelLabel="Not yet"
        confirmLabel="Mark as revised"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) void markRevised(asking.entry);
          setAsking(null);
        }}
      />
      <Dialog
        open={asking?.kind === "remove"}
        title={`Remove ${asking?.entry.topic} from ${asking ? shortDay(asking.entry.date) : "this day"}?`}
        body="Only this revision goes. The topic and its other revisions stay."
        cancelLabel="Keep revision"
        confirmLabel="Remove revision"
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
