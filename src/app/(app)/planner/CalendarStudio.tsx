"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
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
import { scheduleRevision } from "@/lib/study-loop/server/calendar-actions";
import type { CalendarData } from "@/lib/study-loop/server/calendar";
import "./calendar-studio.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Subject dots, in the Stitch order: brand, streak, sky, success. */
const DOTS = ["st-dot-brand", "st-dot-streak", "st-dot-sky", "st-dot-success"];

/** Calendar (Stitch "StudyBuddy — Calendar"): the revision rounds on a month grid, with the selected day beside it. */
export function CalendarStudio({ data }: { data: CalendarData }) {
  const { today, ladder, subjects, topics } = data;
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
  const [addSubject, setAddSubject] = useState(subjects[0]?.id ?? "");
  const [addRound, setAddRound] = useState(1);
  const [addTopic, setAddTopic] = useState("");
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
  const subjectTopics = topics.filter((t) => t.subjectId === addSubject);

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

  const schedule = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const name = addTopic.trim().toLowerCase();
    if (!name || busy) return;
    const topic = subjectTopics.find((t) => t.name.toLowerCase() === name);
    if (!topic) {
      toaster.show({ tone: "danger", title: "Pick a topic from this subject\u2019s syllabus." });
      return;
    }
    setBusy(true);
    const res = await scheduleRevision({ topicId: topic.id, round: addRound, date: selected });
    setBusy(false);
    if (!res.ok) {
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    setAddTopic("");
    toaster.show({
      tone: "success",
      title: `${topic.name} ${res.moved ? "moved to" : "scheduled for"} ${shortDay(selected)}`,
    });
  };

  const jumpToday = () => {
    setMonth(monthOf(today));
    setSelected(today);
  };

  return (
    <main id="main" className="st-main st-calendar">
      <div className="stc-head">
        <div className="stc-head-title">
          <h1 className="stc-h1">Revision Calendar</h1>
          <span className="stc-due-pill">
            <span className="st-dot st-dot-streak" aria-hidden="true" />
            {dueToday} due today &middot; {ladderLabel(ladder)} prompts
          </span>
        </div>
        <div className="stc-head-tools">
          <select
            className="stc-select"
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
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
                  aria-label={`${dayTitle(d)}${isToday ? ", today" : ""}, ${list.length} ${list.length === 1 ? "prompt" : "prompts"}`}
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
              {dayEntries.length} {dayEntries.length === 1 ? "prompt" : "prompts"}
            </span>
          </div>

          <div className="stc-items">
            {dayEntries.length === 0 ? (
              <div className="stc-empty">
                <p className="stc-empty-title">No revisions scheduled for {shortDay(selected)}.</p>
                <p className="stc-empty-body">Use the form below to schedule a topic prompt.</p>
              </div>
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
                  <button
                    type="button"
                    className={`stc-check${e.done ? " is-done" : ""}`}
                    aria-label={e.done ? "Revised" : "Mark as revised"}
                    aria-disabled={e.done || undefined}
                    onClick={() => void markRevised(e)}
                  >
                    <Check size={16} aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form className="stc-add" onSubmit={(e) => void schedule(e)}>
            <span className="stc-add-label">Schedule prompt for this date</span>
            <div className="stc-add-row2">
              <select
                className="stc-input"
                aria-label="Subject"
                value={addSubject}
                onChange={(e) => {
                  setAddSubject(e.target.value);
                  setAddTopic("");
                }}
              >
                {subjects.length === 0 && <option value="">No subjects yet</option>}
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                className="stc-input"
                aria-label="Repetition stage"
                value={addRound}
                onChange={(e) => setAddRound(Number(e.target.value))}
              >
                {ladder.map((_, i) => (
                  <option key={i} value={i + 1}>
                    {repLabel(i + 1, ladder)}
                  </option>
                ))}
              </select>
            </div>
            <div className="stc-add-row">
              <input
                className="stc-input stc-input-grow"
                type="text"
                required
                placeholder="Topic name..."
                aria-label="Topic name"
                list="stc-topic-options"
                autoComplete="off"
                value={addTopic}
                onChange={(e) => setAddTopic(e.target.value)}
              />
              <datalist id="stc-topic-options">
                {subjectTopics.map((t) => (
                  <option key={t.id} value={t.name} />
                ))}
              </datalist>
              <button type="submit" className="stc-add-btn" disabled={busy}>
                Add
              </button>
            </div>
          </form>
        </aside>
      </div>
    </main>
  );
}
