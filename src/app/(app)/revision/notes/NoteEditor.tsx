"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Input } from "@/components/ui";
import { reach } from "@/lib/study-loop/reach";
import { deleteTopicNote, saveTopicNote } from "@/lib/study-loop/server/note-actions";
import type { TopicNoteData } from "@/lib/study-loop/server/topic-note";
import { cleanNote, NOTE_BODY_MAX, NOTE_TITLE_MAX, noteProblem, type TopicNote } from "@/lib/study-loop/topic-note";
import "./note.css";

const EMPTY: TopicNote = { title: "", body: "" };

/** Writes, changes or deletes one topic's note. */
export function NoteEditor({ data }: { data: TopicNoteData }) {
  const toaster = useToaster();
  const router = useRouter();
  /** The note as the database has it. */
  const [saved, setSaved] = useState(data.note);
  const [draft, setDraft] = useState(data.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [asking, setAsking] = useState<"delete" | "leave" | null>(null);

  const dirty = draft.title !== saved.title || draft.body !== saved.body;
  const exists = saved.title !== "" || saved.body !== "";

  // Closing or reloading the tab with unsaved words gets the browser's own warning.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // The back arrow in the top bar on phones asks first too.
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: Event) => {
      e.preventDefault();
      setAsking("leave");
    };
    window.addEventListener("sb-back", ask);
    return () => window.removeEventListener("sb-back", ask);
  }, [dirty]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = noteProblem(draft);
    if (problem) return setError(problem);
    const note = cleanNote(draft);
    setBusy(true);
    const res = await reach(saveTopicNote(data.topicId, note));
    setBusy(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    setSaved(note);
    setDraft(note);
    toaster.show({ tone: "success", title: "Note saved.", body: data.topic });
  };

  const remove = async () => {
    setAsking(null);
    setBusy(true);
    const res = await reach(deleteTopicNote(data.topicId));
    setBusy(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    setSaved(EMPTY);
    setDraft(EMPTY);
    setError(undefined);
    toaster.show({ tone: "success", title: "Note deleted.", body: data.topic });
  };

  return (
    <div className="nt">
      <Link
        href="/revision"
        className="st-link nt-back"
        onClick={(e) => {
          if (!dirty || e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          setAsking("leave");
        }}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to Revision
      </Link>

      <header className="nt-head">
        <h1 className="nt-title">{data.topic}</h1>
        {data.place && <p className="nt-place">{data.place}</p>}
      </header>

      <form className="st-card nt-form" onSubmit={(e) => void save(e)} noValidate aria-label={`Note for ${data.topic}`}>
        <Input
          label="Title"
          value={draft.title}
          maxLength={NOTE_TITLE_MAX}
          placeholder="The one thing to remember"
          autoComplete="off"
          error={error}
          hint="Shows in the Notes column on Revision."
          readOnly={busy}
          onChange={(e) => {
            setDraft({ ...draft, title: e.target.value });
            setError(undefined);
          }}
        />
        <div className="sb-field">
          <label className="sb-label" htmlFor="note-body">
            Description
          </label>
          <textarea
            id="note-body"
            className="sb-input nt-body"
            value={draft.body}
            maxLength={NOTE_BODY_MAX}
            rows={12}
            placeholder="Formulas, steps, examples, mistakes to avoid"
            readOnly={busy}
            onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          />
        </div>
        <div className="nt-actions">
          {exists && (
            <Button variant="danger" disabled={busy} onClick={() => setAsking("delete")}>
              Delete note
            </Button>
          )}
          <Button type="submit" className="nt-save" disabled={busy || !dirty}>
            Save note
          </Button>
        </div>
      </form>

      <Dialog
        open={asking === "delete"}
        title="Delete this note?"
        body={`The title and description are deleted. ${data.topic} and its revisions stay.`}
        cancelLabel="Keep note"
        confirmLabel="Delete note"
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => void remove()}
      />
      <Dialog
        open={asking === "leave"}
        title="Leave without saving?"
        body="Your changes to this note will be lost."
        cancelLabel="Keep writing"
        confirmLabel="Leave"
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => router.push("/revision")}
      />
    </div>
  );
}
