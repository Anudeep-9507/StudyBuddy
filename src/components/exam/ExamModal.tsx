"use client";

import { useId, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Modal } from "@/components/ui";
import { EXAM_NAME_MAX, examProblem, type Exam, type ExamPlan } from "@/lib/study-loop/exam";
import { saveExam } from "@/lib/study-loop/server/exam-actions";
import "./exam.css";

/** Adds, changes or removes the exam the countdown runs to. */
export function ExamModal({ open, plan, today, onClose }: { open: boolean; plan: ExamPlan; today: string; onClose: () => void }) {
  const isSet = plan.status === "set";
  return (
    <Modal
      open={open}
      title={isSet ? "Change your exam" : "Add your exam"}
      description="Today counts down the days to it."
      size="sm"
      onClose={onClose}
    >
      <ExamForm plan={plan} today={today} onClose={onClose} />
    </Modal>
  );
}

function ExamForm({ plan, today, onClose }: { plan: ExamPlan; today: string; onClose: () => void }) {
  const id = useId();
  const toaster = useToaster();
  // An exam that has passed is replaced by the next one, so its dates don't carry over.
  const old = plan.status === "set" ? plan.exam : null;
  const past = !!old && old.date < today;
  const [name, setName] = useState(old ? (past ? "" : old.name) : plan.status === "set" ? "" : plan.suggestion.name);
  const [date, setDate] = useState(old ? (past ? "" : old.date) : plan.status === "set" ? "" : (plan.suggestion.date ?? ""));
  const [startsOn, setStartsOn] = useState(old && !past ? old.startsOn : today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const save = async (exam: Exam | null) => {
    setBusy(true);
    setError(null);
    const res = await saveExam(exam);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toaster.show({ tone: "success", title: exam ? `Counting down to ${exam.name.trim()}.` : "Exam removed." });
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const exam = { name, date, startsOn };
    const problem = examProblem(exam, today);
    if (problem) setError(problem);
    else void save(exam);
  };

  return (
    <form className="ex-form" onSubmit={submit} noValidate aria-label="Your exam">
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-name`}>
          Exam
        </label>
        <input
          id={`${id}-name`}
          className="sb-input"
          value={name}
          maxLength={EXAM_NAME_MAX}
          placeholder="UPSC Prelims, GATE, finals"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="ex-form-dates">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-date`}>
            Exam date
          </label>
          <input id={`${id}-date`} className="sb-input" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-start`}>
            Preparing since
          </label>
          <input id={`${id}-start`} className="sb-input" type="date" max={today} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        </div>
      </div>
      {error && (
        <p role="alert" className="ex-form-error">
          {error}
        </p>
      )}
      <div className="ex-form-actions sb-sheet-actions">
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy}>
          Save exam
        </Button>
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
          Cancel
        </Button>
        {old && (
          <Button size="sm" variant="danger" className="ex-form-remove" disabled={busy} onClick={() => setConfirmRemove(true)}>
            Remove
          </Button>
        )}
      </div>
      <Dialog
        open={confirmRemove}
        title={`Remove ${old?.name}?`}
        body="Its countdown goes from Today. Your study data stays."
        cancelLabel="Keep exam"
        confirmLabel="Remove exam"
        tone="danger"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          void save(null);
        }}
      />
    </form>
  );
}
