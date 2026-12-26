"use client";

import { useId, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Select } from "@/components/ui";
import { reach } from "@/lib/study-loop/reach";
import type { RevisionSubject } from "@/lib/study-loop/revision-table";
import { markTest, saveTest } from "@/lib/study-loop/server/test-actions";
import { readResult, SUBJECT_NAME_MAX, TEST_NAME_MAX, testProblem, type TestRow } from "@/lib/study-loop/test-tracker";

/** Adds a test, or changes one. */
export function TestForm({ test, subjects, today, onClose, onDelete }: {
  test: TestRow | null;
  subjects: RevisionSubject[];
  today: string;
  onClose: () => void;
  onDelete: () => void;
}) {
  const id = useId();
  const toaster = useToaster();
  const [name, setName] = useState(test?.name ?? "");
  const [subjectId, setSubjectId] = useState(test?.subjectId ?? "");
  const [newSubject, setNewSubject] = useState("");
  const [date, setDate] = useState(test?.date ?? today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = [{ value: "", label: "All subjects" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))];
  // A test can belong to a subject that was archived since.
  if (test?.subjectId && test.subject && !subjects.some((s) => s.id === test.subjectId)) options.push({ value: test.subjectId, label: test.subject });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const draft = { name, subjectId: subjectId || null, newSubject, date };
    const problem = testProblem(draft);
    setError(problem);
    if (problem) return;
    setBusy(true);
    const res = await reach(saveTest(test?.id ?? null, draft));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toaster.show({ tone: "success", title: test ? "Test saved." : `${name.trim()} added.` });
    onClose();
  };

  return (
    <form className="tt-form" onSubmit={(e) => void submit(e)} noValidate aria-label={test ? "Edit test" : "Add a test"}>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-name`}>
          Test
        </label>
        <input
          id={`${id}-name`}
          className="sb-input"
          value={name}
          maxLength={TEST_NAME_MAX}
          placeholder="Mock test 1"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="tt-pair">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-subject`}>
            Subject
          </label>
          <Select id={`${id}-subject`} value={subjectId} options={options} disabled={!!newSubject.trim()} onChange={setSubjectId} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-date`}>
            Test date
          </label>
          <input id={`${id}-date`} className="sb-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-new-subject`}>
          Subject not listed?
        </label>
        <input
          id={`${id}-new-subject`}
          className="sb-input"
          value={newSubject}
          maxLength={SUBJECT_NAME_MAX}
          placeholder={"Add a subject that isn\u2019t listed"}
          autoComplete="off"
          onChange={(e) => setNewSubject(e.target.value)}
        />
        {newSubject.trim() && <p className="sb-hint">It joins your subjects in Syllabus too.</p>}
      </div>
      <FormError text={error} />
      <div className="tt-actions sb-sheet-actions">
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy}>
          {test ? "Save test" : "Add test"}
        </Button>
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
          Cancel
        </Button>
        {test && (
          <Button size="sm" variant="danger" className="tt-delete" disabled={busy} onClick={onDelete}>
            Delete
          </Button>
        )}
      </div>
    </form>
  );
}

/** Marks a test as taken, with its result when it is out, or changes the result of a taken one. */
export function ResultForm({ test, usualMax, onClose }: { test: TestRow; usualMax: number | null; onClose: () => void }) {
  const id = useId();
  const toaster = useToaster();
  const [score, setScore] = useState(test.result ? String(test.result.score) : "");
  const [max, setMax] = useState(String(test.result?.max ?? usualMax ?? ""));
  // The total filled in for them isn't an answer by itself.
  const [maxTyped, setMaxTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const read = readResult(score, score.trim() || maxTyped ? max : "");
    if ("problem" in read) return setError(read.problem);
    if (test.taken && !read.result) return setError("Enter your marks.");
    setError(null);
    setBusy(true);
    const res = await reach(markTest(test.id, true, read.result));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toaster.show({ tone: "success", title: read.result ? "Result saved." : "Marked as taken." });
    onClose();
  };

  return (
    <form className="tt-form" onSubmit={(e) => void submit(e)} noValidate aria-label={`Result of ${test.name}`}>
      <div className="tt-pair">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-score`}>
            Your marks
          </label>
          <input id={`${id}-score`} className="sb-input" type="number" step="any" value={score} autoComplete="off" onChange={(e) => setScore(e.target.value)} />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-max`}>
            Out of
          </label>
          <input
            id={`${id}-max`}
            className="sb-input"
            type="number"
            step="any"
            min="0"
            value={max}
            autoComplete="off"
            onChange={(e) => {
              setMax(e.target.value);
              setMaxTyped(e.target.value !== "");
            }}
          />
        </div>
      </div>
      {!test.taken && <p className="sb-hint">No result yet? Leave your marks empty and add them later.</p>}
      <FormError text={error} />
      <div className="tt-actions sb-sheet-actions">
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy}>
          {test.taken ? "Save result" : "Mark as taken"}
        </Button>
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function FormError({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="tt-error">
      {text}
    </p>
  ) : null;
}
