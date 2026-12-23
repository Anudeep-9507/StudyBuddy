"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui";
import { addSubject } from "@/lib/study-loop/server/syllabus-actions";
import "@/app/(app)/syllabus/syllabus.css";

interface AddSubjectProps {
  onClose: () => void;
  onAdded: (id: string) => void;
}

/** The "Add a subject" form, on Syllabus and from the subject list of a slot. */
export function AddSubjectModal({ open, onClose, onAdded }: AddSubjectProps & { open: boolean }) {
  return (
    <Modal
      open={open}
      title="Add a subject"
      description={"Name it, and add the exam or target date it\u2019s for. Chapters and topics come next."}
      size="sm"
      onClose={onClose}
    >
      <AddSubjectForm onClose={onClose} onAdded={onAdded} />
    </Modal>
  );
}

function AddSubjectForm({ onClose, onAdded }: AddSubjectProps) {
  const [name, setName] = useState("");
  const [exam, setExam] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await addSubject(name, exam);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onAdded(res.id);
  };
  return (
    <form className="sy-modal-form" onSubmit={submit}>
      <label className="sy-modal-field">
        <span className="sy-new-label">Subject name</span>
        <input
          className="sy-field"
          type="text"
          required
          maxLength={80}
          placeholder="e.g. Biochemistry"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="sy-modal-field">
        <span className="sy-new-label">Exam or target (optional)</span>
        <input
          className="sy-field"
          type="text"
          maxLength={60}
          placeholder="e.g. MCAT · May 18"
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
          {saving ? "Creating\u2026" : "Create Subject"}
        </button>
      </div>
    </form>
  );
}
