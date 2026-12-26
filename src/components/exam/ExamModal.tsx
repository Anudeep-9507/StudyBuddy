"use client";

import { useId, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Modal, Select } from "@/components/ui";
import { AIM_KINDS, AIM_WORDS, EXAM_NAME_MAX, examProblem, type AimKind, type Exam, type ExamPlan } from "@/lib/study-loop/exam";
import { reach } from "@/lib/study-loop/reach";
import { saveExam } from "@/lib/study-loop/server/exam-actions";
import "./exam.css";

const KIND_OPTIONS = AIM_KINDS.map((k) => ({ value: k, label: AIM_WORDS[k].choice }));

/** What the plan is about: its own kind when set, else what they said in the welcome questions, else an exam. */
export function planKind(plan: ExamPlan): AimKind {
  return plan.status === "set" ? plan.exam.kind : (plan.kind ?? "exam");
}

/**
 * Adds, changes or removes what Today counts down to: an exam, or a goal of another kind. `canSwitch` lets the kind
 * change too (Settings); Today keeps to the kind already chosen.
 */
export function ExamModal({ open, plan, today, canSwitch = false, onClose }: {
  open: boolean;
  plan: ExamPlan;
  today: string;
  canSwitch?: boolean;
  onClose: () => void;
}) {
  const isSet = plan.status === "set";
  const isExam = planKind(plan) === "exam";
  return (
    <Modal
      open={open}
      title={canSwitch ? "What you\u2019re working towards" : isExam ? (isSet ? "Change your exam" : "Add your exam") : isSet ? "Change your goal" : "Add your goal"}
      description={isExam && !canSwitch ? "Today counts down the days to it." : "Today shows it at the top, and counts down when it has a date."}
      size="sm"
      onClose={onClose}
    >
      <ExamForm plan={plan} today={today} canSwitch={canSwitch} onClose={onClose} />
    </Modal>
  );
}

function ExamForm({ plan, today, canSwitch, onClose }: { plan: ExamPlan; today: string; canSwitch: boolean; onClose: () => void }) {
  const id = useId();
  const toaster = useToaster();
  // A date that has passed is replaced by the next one, so the old words don't carry over.
  const old = plan.status === "set" ? plan.exam : null;
  const past = !!old?.date && old.date < today;
  const [kind, setKind] = useState<AimKind>(planKind(plan));
  const [name, setName] = useState(old ? (past ? "" : old.name) : plan.status === "set" ? "" : plan.suggestion.name);
  const [date, setDate] = useState(old ? (past ? "" : (old.date ?? "")) : plan.status === "set" ? "" : (plan.suggestion.date ?? ""));
  const [startsOn, setStartsOn] = useState(old && !past ? old.startsOn : today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const words = AIM_WORDS[kind];
  const isExam = kind === "exam";

  const save = async (exam: Exam | null) => {
    setBusy(true);
    setError(null);
    const res = await reach(saveExam(exam, kind));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toaster.show({
      tone: "success",
      title: !exam ? `${isExam ? "Exam" : "Goal"} removed.` : exam.date ? `Counting down to ${exam.name.trim()}.` : `${exam.name.trim()} is on Today.`,
    });
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const exam: Exam = { kind, name, date: date || null, startsOn };
    const problem = examProblem(exam, today);
    if (problem) setError(problem);
    else void save(exam);
  };

  return (
    <form className="ex-form" onSubmit={submit} noValidate aria-label={isExam ? "Your exam" : "Your goal"}>
      {canSwitch && (
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-kind`}>
            Working towards
          </label>
          <Select
            id={`${id}-kind`}
            value={kind}
            options={KIND_OPTIONS}
            onChange={(v) => {
              setKind(v as AimKind);
              setError(null);
            }}
          />
        </div>
      )}
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-name`}>
          {words.name}
        </label>
        <input
          id={`${id}-name`}
          className="sb-input"
          value={name}
          maxLength={EXAM_NAME_MAX}
          placeholder={words.placeholder}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="ex-form-dates">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-date`}>
            {words.date}
          </label>
          <input id={`${id}-date`} className="sb-input" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-start`}>
            {words.start}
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
          {isExam ? "Save exam" : "Save"}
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
        body={`It goes from the top of Today. Your study data stays.`}
        cancelLabel="Keep it"
        confirmLabel="Remove"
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
