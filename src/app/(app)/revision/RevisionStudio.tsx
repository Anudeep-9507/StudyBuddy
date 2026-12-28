"use client";

import { Check, Clock, NotebookPen, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { useEmptyPage } from "@/components/buddy/useEmptyPage";
import { useToaster } from "@/components/study-loop/Toaster";
import { RevisionCheck } from "@/components/study-loop/RevisionCheck";
import { Button, EmptyState, Modal } from "@/components/ui";
import { useAimWords } from "@/components/shell/useAimWords";
import { cap } from "@/lib/aim-words";
import { cx } from "@/lib/cx";
import { relativeDay } from "@/lib/study-loop/dates";
import { reach } from "@/lib/study-loop/reach";
import {
  filterRows,
  ladderCaption,
  nextAfterToday,
  nextRepLabel,
  nextUpcoming,
  repAction,
  shortDate,
  withReps,
  type RevisionRow,
} from "@/lib/study-loop/revision-table";
import { setRepDone } from "@/lib/study-loop/server/revision-actions";
import type { RevisionTableData } from "@/lib/study-loop/server/revision-table";
import { AddToRevision, type RevisionPrefill } from "./AddToRevision";
import "./revision-studio.css";

const ORDINALS = ["1st", "2nd", "3rd"];
const ordinal = (n: number) => ORDINALS[n - 1] ?? `${n}th`;

/** A rep waiting for its yes: ticking and un-ticking both ask first. */
type RepAsk = { row: RevisionRow; round: number; done: boolean; cell: Element };

type RepChange = { topicId: string; round: number; done: boolean };

/** Spaced Revision (Stitch "StudyBuddy — Revision"): every studied topic, its reps, and when the next one is due. */
export function RevisionStudio({ data, prefill }: { data: RevisionTableData; prefill?: RevisionPrefill }) {
  const w = useAimWords();
  const toaster = useToaster();
  const [, startTransition] = useTransition();
  const [rows, applyRep] = useOptimistic(data.rows, (current: RevisionRow[], c: RepChange) =>
    current.map((r) =>
      r.topicId === c.topicId
        ? withReps(r, r.reps.map((p) => (p.round === c.round ? { ...p, done: c.done } : p)), data.today)
        : r,
    ),
  );

  useEmptyPage("revision", !data.rows.length);
  const [subjectId, setSubjectId] = useState<string>("all");
  const [dueOnly, setDueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(!!prefill && data.subjects.length > 0);
  /** What the form opens with, when another screen sent the student here to add. */
  const [prefilled, setPrefilled] = useState(prefill);
  const closeAdd = () => {
    setAdding(false);
    if (!prefilled) return;
    setPrefilled(undefined);
    // A reload shouldn't open the form again.
    window.history.replaceState(null, "", "/revision");
  };
  const [asking, setAsking] = useState<RepAsk | null>(null);

  // Due today is the number on the tab. What is late counts apart, as it does there.
  const dueNow = rows.filter((r) => r.status === "due").length;
  const late = rows.filter((r) => r.status === "overdue").length;
  const shown = filterRows(rows, { subjectId, dueOnly, query });
  /** What the picked subject has in revision, whatever else is filtered. */
  const inSubject = filterRows(rows, { subjectId, dueOnly: false, query: "" });
  const subjectName = data.subjects.find((s) => s.id === subjectId)?.name;
  const comingUp = nextUpcoming(inSubject);
  // Each subject has its own schedule, so the header shows one only when a subject is picked.
  const ladder = subjectId !== "all" ? data.subjects.find((s) => s.id === subjectId)?.ladder : null;

  const askRep = (row: RevisionRow, round: number, cell: Element) => {
    const action = repAction(row.reps, round);
    if (action) setAsking({ row, round, done: action === "complete", cell });
  };

  /** When the topic comes back once this rep is ticked, or null after its last one. */
  const nextOn = ({ row, round }: RepAsk) => {
    const rep = row.reps.find((r) => r.round === round);
    const next = row.reps.find((r) => r.round === round + 1);
    return rep && next ? nextAfterToday(rep.dueOn, next.dueOn, data.today) : null;
  };

  const toggleRep = ({ row, round, done, cell }: RepAsk) => {
    setAsking(null);
    const rep = row.reps.find((r) => r.round === round);
    if (!rep) return;
    startTransition(async () => {
      applyRep({ topicId: row.topicId, round, done });
      const res = await reach(setRepDone(rep.id, done));
      if (!res.ok) toaster.show({ tone: "danger", title: res.error });
      else emitBuddy(done ? "revision-done" : "revision-undone", { target: cell });
    });
  };

  return (
    <div className="rv">
      {/* Page header row */}
      <div className="rv-head">
        <div className="rv-head-title">
          <h1 className="rv-h1">Spaced {w.review.page}</h1>
          <span className="rv-summary">
            <span className="rv-dot rv-dot-streak" aria-hidden="true" />
            {dueNow} due today{late > 0 && <> &middot; {late} overdue</>} &middot; {rows.length} tracked
          </span>
        </div>
        <div className="rv-head-tools">
          <div className="rv-search">
            <Search className="rv-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder={`Search ${w.topic.one} or note...`}
              aria-label={`Search ${w.topic.one} or note`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="rv-input rv-search-input"
            />
          </div>
          <button type="button" className="rv-add-btn" aria-haspopup="dialog" onClick={() => setAdding(true)} disabled={!data.subjects.length}>
            <Plus aria-hidden="true" />
            Add {cap(w.topic.one)}
          </button>
        </div>
      </div>

      {/* Subject and due filter strip */}
      <div className="rv-filters">
        <div className="rv-pills" role="group" aria-label={`Filter by ${w.subject.one}`}>
          {[{ id: "all", name: `All ${cap(w.subject.many)}` }, ...data.subjects].map((s) => (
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

      {/* Add to revision: subject, its chapters as dropdowns, then the schedule (the subject's last choice is picked) */}
      <Modal
        open={adding}
        title={`Add ${w.topic.many} to ${w.review.page.toLowerCase()}`}
        description={`Pick ${w.subject.a} ${w.subject.one} and the ${w.topic.many} to ${w.review.verb}, then how often they come back.`}
        size="md"
        onClose={closeAdd}
      >
        <AddToRevision
          key={subjectId}
          data={data}
          initialSubjectId={subjectId !== "all" ? subjectId : (data.subjects[0]?.id ?? "")}
          prefill={prefilled}
          onClose={closeAdd}
        />
      </Modal>

      {/* The spaced-repetition table */}
      <section aria-label="Spaced repetition schedule" className="rv-card">
        <div className="rv-scroll">
          <table className="rv-table">
            <thead>
              <tr>
                <th scope="col" className="rv-first">{cap(w.subject.one)}</th>
                <th scope="col">{cap(w.topic.one)}</th>
                <th scope="col">Date Learned</th>
                <th scope="col">
                  <div className="rv-th-reps">
                    <span>Spaced Reps</span>
                    {ladder && <span className="rv-th-ladder">{ladderCaption(ladder)}</span>}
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
                    {!data.subjects.length ? (
                      <EmptyState
                        title={`No ${w.subject.many} yet`}
                        body={`Add ${w.subject.a} ${w.subject.one} and its ${w.topic.many} in ${w.plan}, then bring them here to ${w.review.verb}.`}
                        action={<Link href="/syllabus" className="st-btn st-btn-tint st-btn-h9">Open {w.plan}</Link>}
                      />
                    ) : rows.length === 0 ? (
                      <EmptyState
                        icon="restart"
                        title={`Nothing to ${w.review.verb} yet`}
                        body={`Pick ${w.topic.many} from your ${w.plan.toLowerCase()} and choose how often they come back.`}
                        action={<Button size="sm" variant="soft" icon="plus" onClick={() => setAdding(true)}>Add {w.topic.one}</Button>}
                      />
                    ) : !inSubject.length ? (
                      <EmptyState
                        icon="restart"
                        title={`Nothing from ${subjectName} yet`}
                        body={`Pick its ${w.topic.many} to ${w.review.verb} and choose how often they come back.`}
                        action={<Button size="sm" variant="soft" icon="plus" onClick={() => setAdding(true)}>Add {w.topic.one}</Button>}
                      />
                    ) : dueOnly && !query.trim() ? (
                      <EmptyState
                        icon="check"
                        title={`Nothing to ${w.review.verb} today`}
                        body={comingUp ? `Your next one is ${comingUp.topic}, ${relativeDay(comingUp.nextDueOn, data.today)}.` : `You\u2019ve finished every ${w.review.one} here.`}
                        action={<Button size="sm" variant="soft" onClick={() => setDueOnly(false)}>Show all {w.topic.many}</Button>}
                      />
                    ) : (
                      <EmptyState
                        icon="search"
                        title={`No ${w.topic.many} match`}
                        body={`Nothing${subjectName ? ` in ${subjectName}` : ""} matches \u201c${query.trim()}\u201d${dueOnly ? " and is due today" : ""}.`}
                        action={
                          <Button
                            size="sm"
                            variant="soft"
                            onClick={() => {
                              setSubjectId("all");
                              setDueOnly(false);
                              setQuery("");
                            }}
                          >
                            Clear filters
                          </Button>
                        }
                      />
                    )}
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
                                onClick={(e) => askRep(row, rep.round, e.currentTarget)}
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
                    <td className="rv-last rv-note">
                      <Link
                        href={`/revision/notes?topic=${row.topicId}`}
                        className={cx("rv-note-link", !row.note && "is-empty")}
                        title={row.note ?? undefined}
                        aria-label={row.note ? `Note for ${row.topic}: ${row.note}` : `Add a note for ${row.topic}`}
                      >
                        <NotebookPen aria-hidden="true" />
                        <span>{row.note || "Add note"}</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {asking && (
        <RevisionCheck
          topic={asking.row.topic}
          subject={asking.row.subject}
          round={asking.round}
          rounds={asking.row.reps.length}
          undo={!asking.done}
          nextOn={nextOn(asking)}
          today={data.today}
          onCancel={() => setAsking(null)}
          onConfirm={() => toggleRep(asking)}
        />
      )}
    </div>
  );
}
