"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Dialog, Icon } from "@/components/ui";
import { examCountdown, examDay, inWeeks, type Exam } from "@/lib/study-loop/exam";
import { saveExam } from "@/lib/study-loop/server/exam-actions";
import type { ExamData } from "@/lib/study-loop/server/exam";
import { ExamModal } from "./ExamModal";
import "./exam.css";

/**
 * The strip across the top of Today: asks once whether the student is preparing for an exam, then counts down to it
 * on a timeline from the day they started to exam day. Nothing shows once they say "Not now" (Settings can add one).
 */
export function ExamStrip({ today, plan }: ExamData) {
  const toaster = useToaster();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  if (!plan) return null;

  const clear = async (done: string) => {
    setBusy(true);
    const res = await saveExam(null);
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
            onClick={() => void clear("Okay. You can add an exam in Settings any time.")}
          >
            Not now
          </button>
        </div>
        {modal}
      </section>
    );

  const past = plan.exam.date < today;
  return (
    <section className={`st-card ex-strip is-${examCountdown(plan.exam, today).phase}`} aria-label="Exam countdown">
      <Countdown exam={plan.exam} today={today} />
      <div className="ex-actions">
        <button
          type="button"
          className={`st-btn st-btn-h8 ${past ? "st-btn-primary" : "st-btn-quiet"}`}
          aria-haspopup="dialog"
          aria-label={past ? "Add your next exam" : "Change exam"}
          onClick={() => setEditing(true)}
        >
          {past ? "Next exam" : "Change"}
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
        title={`Remove ${plan.exam.name}?`}
        body="Its countdown goes from Today. Your study data stays."
        cancelLabel="Keep exam"
        confirmLabel="Remove exam"
        tone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          void clear("Countdown cleared.");
        }}
      />
    </section>
  );
}

function Countdown({ exam, today }: { exam: Exam; today: string }) {
  const c = examCountdown(exam, today);
  const weeks = inWeeks(c.daysLeft);
  return (
    <>
      <div className="ex-count">
        <h2 className="ex-name" title={exam.name}>
          {exam.name}
        </h2>
        <p className="ex-left">
          {c.count != null && <span className="ex-number">{c.count}</span>} <span className={c.count == null ? "ex-words" : undefined}>{c.headline}</span>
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
          <span>Exam {examDay(exam.date, today)}</span>
        </div>
      </div>
    </>
  );
}
