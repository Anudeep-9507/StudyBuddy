"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Icon, type IconName } from "@/components/ui";
import { AIM_WORDS, dayOf, examCountdown, examDay, inWeeks, type AimKind, type Exam } from "@/lib/study-loop/exam";
import { reach } from "@/lib/study-loop/reach";
import { saveExam } from "@/lib/study-loop/server/exam-actions";
import type { ExamData } from "@/lib/study-loop/server/exam";
import { ExamModal } from "./ExamModal";
import "./exam.css";

const KIND_ICON: Record<AimKind, IconName> = {
  exam: "trophy",
  school: "book",
  skill: "sparkle",
  work: "chart-column",
  habit: "repeat",
  other: "globe",
};

/**
 * The strip across the top of Today, fitted to what the student is working towards. An exam: asks once, then counts
 * down on a timeline from the day they started to exam day. Any other goal: counts down the same way when it has a
 * date, and otherwise shows which day of it today is ("Day 12" for a habit). Nothing shows once they say "Not now"
 * (Settings can add one).
 */
export function ExamStrip({ today, plan }: ExamData) {
  const toaster = useToaster();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  if (!plan) return null;

  const clear = async (done: string, kind: AimKind) => {
    setBusy(true);
    const res = await reach(saveExam(null, kind));
    setBusy(false);
    toaster.show(res.ok ? { tone: "success", title: done } : { tone: "danger", title: res.error });
  };
  // The modal stays mounted when the strip goes, so closing it hands focus back cleanly.
  const modal = <ExamModal open={editing} plan={plan} today={today} onClose={() => setEditing(false)} />;

  if (plan.status === "none") return modal;
  if (plan.status !== "set")
    return (
      <section className="st-card ex-strip ex-ask" aria-label="Your exam">
        <span className="ex-icon">
          <Icon name="calendar" size={20} />
        </span>
        <div className="ex-ask-text">
          <h2 className="ex-ask-title">Are you preparing for an exam?</h2>
          <p className="st-meta ex-ask-lead">Add its date and Today will count down the days.</p>
        </div>
        <div className="ex-actions">
          <button type="button" className="st-btn st-btn-h9 st-btn-primary" aria-haspopup="dialog" onClick={() => setEditing(true)}>
            Add exam date
          </button>
          <button
            type="button"
            className="st-btn st-btn-h9 st-btn-quiet"
            disabled={busy}
            onClick={() => void clear("Okay. You can add an exam in Settings any time.", plan.kind ?? "exam")}
          >
            Not now
          </button>
        </div>
        {modal}
      </section>
    );

  const { exam } = plan;
  const isExam = exam.kind === "exam";
  const past = !!exam.date && exam.date < today;
  const phase = exam.date ? examCountdown({ date: exam.date, startsOn: exam.startsOn }, today).phase : "open";
  return (
    <section className={`st-card ex-strip is-${phase}${isExam ? "" : " is-goal"}`} aria-label={isExam ? "Exam countdown" : "Your goal"}>
      {exam.date ? <Countdown exam={{ ...exam, date: exam.date }} today={today} /> : <DayCount exam={exam} today={today} />}
      <div className="ex-actions">
        <button
          type="button"
          className={`st-btn st-btn-h8 ${past ? "st-btn-primary" : "st-btn-quiet"}`}
          aria-haspopup="dialog"
          aria-label={past ? (isExam ? "Add your next exam" : "Set your next goal") : isExam ? "Change exam" : "Change goal"}
          onClick={() => setEditing(true)}
        >
          {past ? (isExam ? "Next exam" : "Next goal") : "Change"}
        </button>
        {past && (
          <button type="button" className="st-btn st-btn-h8 st-btn-quiet" disabled={busy} onClick={() => setConfirmClear(true)}>
            Clear
          </button>
        )}
      </div>
      {modal}
      <Dialog
        open={confirmClear}
        title={`Remove ${exam.name}?`}
        body="It goes from the top of Today. Your study data stays."
        cancelLabel="Keep it"
        confirmLabel="Remove"
        tone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          void clear("Countdown cleared.", exam.kind);
        }}
      />
    </section>
  );
}

function Countdown({ exam, today }: { exam: Exam & { date: string }; today: string }) {
  const c = examCountdown(exam, today);
  const weeks = inWeeks(c.daysLeft);
  const isExam = exam.kind === "exam";
  // An exam is "today"; a goal whose date has come is done.
  const headline = !isExam && c.phase === "today" ? "Due today" : c.headline;
  return (
    <>
      <div className="ex-count">
        <h2 className="ex-name" title={exam.name}>
          {!isExam && <Icon name={KIND_ICON[exam.kind]} size={14} />}
          {exam.name}
        </h2>
        <p className="ex-left">
          {c.count != null && <span className="ex-number">{c.count}</span>} <span className={c.count == null ? "ex-words" : undefined}>{headline}</span>
        </p>
      </div>
      <div className="ex-timeline">
        <div className="ex-track" aria-hidden="true">
          <span className="ex-fill" style={{ width: `${c.share * 100}%` }} />
          {c.phase !== "today" && c.phase !== "past" && <span className="ex-now" style={{ left: `${c.share * 100}%` }} />}
          <span className="ex-end" />
        </div>
        <div className="ex-ends st-meta">
          <span>Started {examDay(exam.startsOn, today)}</span>
          {weeks && <span className="ex-weeks">{weeks} to go</span>}
          <span>
            {AIM_WORDS[exam.kind].end} {examDay(exam.date, today)}
          </span>
        </div>
      </div>
    </>
  );
}

/** A goal with no date: which day of it today is. */
function DayCount({ exam, today }: { exam: Exam; today: string }) {
  const day = dayOf(exam.startsOn, today);
  const habit = exam.kind === "habit";
  return (
    <>
      <div className="ex-count">
        <h2 className="ex-name" title={exam.name}>
          <Icon name={KIND_ICON[exam.kind]} size={14} />
          {exam.name}
        </h2>
        <p className="ex-left">
          {habit ? (
            <>
              <span className="ex-words">Day</span> <span className="ex-number">{day}</span>
            </>
          ) : (
            <>
              <span className="ex-number">{day}</span> {day === 1 ? "day in" : "days in"}
            </>
          )}
        </p>
      </div>
      <p className="st-meta ex-open">
        {habit ? "Show up for it every day." : "Keep chipping away."} Started {examDay(exam.startsOn, today)}. Add a date and Today counts down to it.
      </p>
    </>
  );
}
