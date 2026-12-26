"use client";

import { useState, type FormEvent } from "react";
import { useAimWords } from "@/components/shell/useAimWords";
import { Modal } from "@/components/ui";
import { cap } from "@/lib/aim-words";
import { reach } from "@/lib/study-loop/reach";
import { addSubject } from "@/lib/study-loop/server/syllabus-actions";
import "@/app/(app)/syllabus/syllabus.css";

interface AddSubjectProps {
  onClose: () => void;
  onAdded: (id: string) => void;
}

/** The "Add a subject" form, on Syllabus and from the subject list of a slot. */
export function AddSubjectModal({ open, onClose, onAdded }: AddSubjectProps & { open: boolean }) {
  const w = useAimWords();
  const study = w.subject.one === "subject";
  return (
    <Modal
      open={open}
      title={`Add ${w.subject.a} ${w.subject.one}`}
      description={`Name it${study ? ", and add the exam or target date it\u2019s for" : ""}. ${cap(w.chapter.many)} and ${w.topic.many} come next.`}
      size="sm"
      onClose={onClose}
    >
      <AddSubjectForm onClose={onClose} onAdded={onAdded} />
    </Modal>
  );
}

function AddSubjectForm({ onClose, onAdded }: AddSubjectProps) {
  const w = useAimWords();
  const study = w.subject.one === "subject";
  const [name, setName] = useState("");
  const [exam, setExam] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await reach(addSubject(name, exam));
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onAdded(res.id);
  };
  return (
    <form className="sy-modal-form" onSubmit={submit}>
      <label className="sy-modal-field">
        <span className="sy-new-label">{cap(w.subject.one)} name</span>
        <input
          className="sy-field"
          type="text"
          required
          maxLength={80}
          placeholder={`e.g. ${w.example}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="sy-modal-field">
        <span className="sy-new-label">{study ? "Exam or target (optional)" : "Target (optional)"}</span>
        <input
          className="sy-field"
          type="text"
          maxLength={60}
          placeholder={study ? "e.g. MCAT \u00b7 May 18" : "e.g. Done by May 18"}
          value={exam}
          onChange={(e) => setExam(e.target.value)}
        />
      </label>
      {error && (
        <p className="sy-error" role="alert">
          {error}
        </p>
      )}
      <div className="sy-modal-actions sb-sheet-actions">
        <button type="button" className="sy-btn sy-btn-quiet sb-sheet-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="sb-sheet-main sy-btn sy-btn-primary sy-btn-sm" style={{ padding: "0 16px" }} disabled={saving}>
          {saving ? "Creating\u2026" : `Create ${cap(w.subject.one)}`}
        </button>
      </div>
    </form>
  );
}
