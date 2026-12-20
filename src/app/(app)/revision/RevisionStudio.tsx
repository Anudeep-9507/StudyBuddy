"use client";

import { Check, Clock, Plus, Search } from "lucide-react";
import { useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { cx } from "@/lib/cx";
import {
  dueCount,
  filterRows,
  ladderCaption,
  nextRepLabel,
  repAction,
  shortDate,
  withReps,
  type RevisionRow,
} from "@/lib/study-loop/revision-table";
import { addRevisionTopic, setRepDone } from "@/lib/study-loop/server/revision-actions";
import type { RevisionTableData } from "@/lib/study-loop/server/revision-table";
import "./revision-studio.css";

const ORDINALS = ["1st", "2nd", "3rd"];
const ordinal = (n: number) => ORDINALS[n - 1] ?? `${n}th`;

type RepChange = { topicId: string; round: number; done: boolean };

/** Spaced Revision (Stitch "StudyBuddy — Revision"): every studied topic, its reps, and when the next one is due. */
export function RevisionStudio({ data }: { data: RevisionTableData }) {
  const toaster = useToaster();
  const [, startTransition] = useTransition();
  const [rows, applyRep] = useOptimistic(data.rows, (current: RevisionRow[], c: RepChange) =>
    current.map((r) =>
      r.topicId === c.topicId
        ? withReps(r, r.reps.map((p) => (p.round === c.round ? { ...p, done: c.done } : p)), data.today)
        : r,
    ),
  );

  const [subjectId, setSubjectId] = useState<string>("all");
  const [dueOnly, setDueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const shown = filterRows(rows, { subjectId, dueOnly, query });

  const toggleRep = (row: RevisionRow, round: number) => {
    const action = repAction(row.reps, round);
    const rep = row.reps.find((r) => r.round === round);
    if (!action || !rep) return;
    const done = action === "complete";
    startTransition(async () => {
      applyRep({ topicId: row.topicId, round, done });
      const res = await setRepDone(rep.id, done);
      if (!res.ok) toaster.show({ tone: "danger", title: res.error });
    });
  };

  const openAdd = () => {
    setAdding(true);
    requestAnimationFrame(() => titleRef.current?.focus());
  };

  const submitAdd = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    setSaving(true);
    const res = await addRevisionTopic(String(fd.get("subject")), String(fd.get("title") ?? ""), String(fd.get("note") ?? ""));
    setSaving(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    form.reset();
    setAdding(false);
  };

  return (
    <div className="rv">
      {/* Page header row */}
      <div className="rv-head">
        <div className="rv-head-title">
          <h1 className="rv-h1">Spaced Revision</h1>
          <span className="rv-summary">
            <span className="rv-dot rv-dot-streak" aria-hidden="true" />
            {dueCount(rows)} due today &middot; {rows.length} tracked
          </span>
        </div>
        <div className="rv-head-tools">
          <div className="rv-search">
            <Search className="rv-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search topic or note..."
              aria-label="Search topic or note"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="rv-input rv-search-input"
            />
          </div>
          <button type="button" className="rv-add-btn" onClick={openAdd} disabled={!data.subjects.length}>
            <Plus aria-hidden="true" />
            Add Topic
          </button>
        </div>
      </div>

      {/* Subject and due filter strip */}
      <div className="rv-filters">
        <div className="rv-pills" role="group" aria-label="Filter by subject">
          {[{ id: "all", name: "All Subjects" }, ...data.subjects].map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={subjectId === s.id}
              className={cx("rv-pill", subjectId === s.id && "is-active")}
              onClick={() => setSubjectId(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={dueOnly} className={cx("rv-due-btn", dueOnly && "is-active")} onClick={() => setDueOnly((v) => !v)}>
          <Clock aria-hidden="true" />
          Due today only
        </button>
      </div>

      {/* Inline add-topic form */}
      {adding && (
        <form className="rv-add-form" onSubmit={submitAdd}>
          <select name="subject" aria-label="Subject" className="rv-field rv-field-subject" defaultValue={subjectId !== "all" ? subjectId : data.subjects[0]?.id}>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            ref={titleRef}
            name="title"
            type="text"
            required
            maxLength={160}
            placeholder="Sub-topic name (e.g. Aldol Condensation)"
            aria-label="Sub-topic name"
            className="rv-field rv-field-title"
          />
          <input
            name="note"
            type="text"
            maxLength={140}
            placeholder="Short recall note (optional)"
            aria-label="Short recall note"
            className="rv-field rv-field-note"
          />
          <div className="rv-add-actions">
            <button type="button" className="rv-cancel" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button type="submit" className="rv-save" disabled={saving}>
              Save
            </button>
          </div>
        </form>
      )}

      {/* The spaced-repetition table */}
      <section aria-label="Spaced repetition schedule" className="rv-card">
        <div className="rv-scroll">
          <table className="rv-table">
            <thead>
              <tr>
                <th scope="col" className="rv-first">Subject</th>
                <th scope="col">Sub-Topic</th>
                <th scope="col">Date Learned</th>
                <th scope="col">
                  <div className="rv-th-reps">
                    <span>Spaced Reps</span>
                    <span className="rv-th-ladder">{ladderCaption(data.ladder)}</span>
                  </div>
                </th>
                <th scope="col">Next Rep</th>
                <th scope="col" className="rv-last">Notes</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="rv-empty">
                    {rows.length === 0
                      ? "Nothing to revise yet. Mark a topic done in Syllabus, or add one here, and its reps are planned automatically."
                      : "No revision topics match your current filter."}
                  </td>
                </tr>
              ) : (
                shown.map((row) => (
                  <tr key={row.topicId}>
                    <td className="rv-first rv-nowrap">
                      <span className={cx("rv-subject", `tone-${row.tone}`)}>
                        <span className="rv-dot" aria-hidden="true" />
                        {row.subject}
                      </span>
                    </td>
                    <td className="rv-topic">{row.topic}</td>
                    <td className="rv-learned rv-nowrap">{shortDate(row.learnedOn)}</td>
                    <td className="rv-nowrap">
                      <div className="rv-reps">
                        {row.reps.map((rep, i) => {
                          const action = repAction(row.reps, rep.round);
                          return (
                            <span key={rep.id} className="rv-rep-wrap">
                              {i > 0 && <span className="rv-rep-link" aria-hidden="true" />}
                              <button
                                type="button"
                                aria-label={`${ordinal(rep.round)} repetition for ${row.topic}`}
                                aria-pressed={rep.done}
                                aria-disabled={action === null}
                                title={action === null ? (rep.done ? "Un-tick later reps first" : "Tick earlier reps first") : undefined}
                                className={cx("rv-rep", rep.done && "is-done", action === null && "is-locked")}
                                onClick={() => toggleRep(row, rep.round)}
                              >
                                {rep.done ? <Check aria-hidden="true" /> : rep.round}
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="rv-nowrap">
                      <span className={cx("rv-next", `is-${row.status}`)}>
                        {(row.status === "due" || row.status === "overdue") && <span className="rv-dot rv-dot-streak" aria-hidden="true" />}
                        {row.status === "mastered" && <Check aria-hidden="true" />}
                        {nextRepLabel(row)}
                      </span>
                    </td>
                    <td className="rv-last rv-note" title={row.note ?? undefined}>
                      {row.note || "\u2014"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
