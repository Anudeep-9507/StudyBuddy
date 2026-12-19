"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, EmptyState, Input, SubjectItem } from "@/components/ui";
import { relativeDay } from "@/lib/study-loop/dates";
import { completeTopic, undoCompleteTopic } from "@/lib/study-loop/server/actions";
import type { SyllabusSubject, SyllabusTopic } from "@/lib/study-loop/server/syllabus";
import {
  addSyllabusItem,
  deleteSyllabusItem,
  renameSyllabusItem,
  type AddKind,
  type ItemKind,
} from "@/lib/study-loop/server/syllabus-actions";

/** One-line add form: a labelled field and a soft Add button. */
function AddForm({ kind, parentId, label }: { kind: AddKind; parentId?: string; label: string }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await addSyllabusItem(kind, name, parentId);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setError(undefined);
    setName("");
  };
  return (
    <form className="sl-add" onSubmit={submit}>
      <Input label={label} value={name} onChange={(e) => setName(e.target.value)} error={error} maxLength={160} />
      <Button type="submit" variant="soft" icon="plus" disabled={saving}>
        Add
      </Button>
    </form>
  );
}

const DELETE_BODY: Record<ItemKind, string> = {
  subject: "Its chapters, topics and revisions are deleted too. This can\u2019t be undone.",
  chapter: "Its topics and their revisions are deleted too. This can\u2019t be undone.",
  topic: "Its subtopics and revisions are deleted too. This can\u2019t be undone.",
};

/** The edit panel under a row: rename, delete (confirmed), and any extra actions for that level. */
function RowEditor({
  kind,
  id,
  name,
  onClose,
  extra,
}: {
  kind: ItemKind;
  id: string;
  name: string;
  onClose: () => void;
  extra?: ReactNode;
}) {
  const toaster = useToaster();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (value.trim() === name) return onClose();
    setSaving(true);
    const res = await renameSyllabusItem(kind, id, value);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    onClose();
  };

  const remove = async () => {
    setConfirming(false);
    const res = await deleteSyllabusItem(kind, id);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({ tone: "success", title: `${name} deleted.` });
  };

  return (
    <div className="sl-editor">
      <form className="sl-add" onSubmit={save}>
        <Input label={`Rename ${kind}`} value={value} onChange={(e) => setValue(e.target.value)} error={error} maxLength={160} />
        <Button type="submit" variant="soft" disabled={saving}>
          Save
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </form>
      <div className="sl-editor-actions">
        {extra}
        <Button size="sm" variant="danger" onClick={() => setConfirming(true)}>
          Delete {kind}
        </Button>
      </div>
      <Dialog
        open={confirming}
        title={`Delete ${name}?`}
        body={DELETE_BODY[kind]}
        cancelLabel={`Keep ${kind}`}
        confirmLabel={`Delete ${kind}`}
        tone="danger"
        onCancel={() => setConfirming(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}

function EditToggle({ name, open, onClick }: { name: string; open: boolean; onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" selected={open} onClick={onClick} aria-label={`Edit ${name}`}>
      Edit
    </Button>
  );
}

function TopicRow({ topic, level, today }: { topic: SyllabusTopic; level: "topic" | "subtopic"; today: string }) {
  const toaster = useToaster();
  const [pending, setPending] = useState(false);
  const [optimistic, setOptimistic] = useState<SyllabusTopic["status"] | null>(null);
  const [editing, setEditing] = useState(false);
  const status = optimistic ?? topic.status;

  const undo = async () => {
    toaster.dismiss();
    const res = await undoCompleteTopic(topic.id);
    if (!res.ok) toaster.show({ tone: "danger", title: res.error });
  };

  const markDone = async () => {
    setPending(true);
    setOptimistic("studied");
    const res = await completeTopic(topic.id);
    setPending(false);
    setOptimistic(null);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({
      tone: "success",
      title: `${topic.name} done.`,
      body: res.firstDueOn
        ? `Next revision ${relativeDay(res.firstDueOn, today)}.`
        : "All its revisions are already done.",
      action: (
        <Button size="sm" variant="ghost" onClick={() => void undo()}>
          Undo
        </Button>
      ),
    });
  };

  const markNotStudied = async () => {
    setEditing(false);
    const res = await undoCompleteTopic(topic.id);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({
      tone: "success",
      title: `${topic.name} marked not studied.`,
      body: "Its open revisions are removed. Revisions you\u2019ve done are kept.",
    });
  };

  return (
    <div>
      <div className="sl-row">
        <SubjectItem name={topic.name} level={level} status={status} />
        {status === "not-started" && (
          <Button size="sm" variant="soft" icon="check" onClick={() => void markDone()} disabled={pending} aria-label={`Mark ${topic.name} done`}>
            Mark done
          </Button>
        )}
        <EditToggle name={topic.name} open={editing} onClick={() => setEditing((v) => !v)} />
      </div>
      {editing && (
        <RowEditor
          kind="topic"
          id={topic.id}
          name={topic.name}
          onClose={() => setEditing(false)}
          extra={
            status !== "not-started" && (
              <Button size="sm" variant="ghost" onClick={() => void markNotStudied()}>
                Mark not studied
              </Button>
            )
          }
        />
      )}
      {(topic.subtopics.length > 0 || (editing && level === "topic")) && (
        <div className="sb-subject-children">
          {topic.subtopics.map((s) => (
            <TopicRow key={s.id} topic={s} level="subtopic" today={today} />
          ))}
          {editing && level === "topic" && <AddForm kind="subtopic" parentId={topic.id} label={`New subtopic in ${topic.name}`} />}
        </div>
      )}
    </div>
  );
}

export function SyllabusTree({ subjects, today }: { subjects: SyllabusSubject[]; today: string }) {
  // Everything starts open, so a newly added subject or chapter is ready for its first topic.
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const toggle = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleEdit = (id: string) => setEditing((cur) => (cur === id ? null : id));

  return (
    <div className="sl-section">
      {subjects.length === 0 ? (
        <EmptyState
          icon="book"
          title="Your syllabus will appear here"
          body="Add a subject, then its chapters and topics. Marking a topic done schedules its revisions."
        />
      ) : (
        <div className="sl-tree">
          {subjects.map((s) => (
            <div key={s.id}>
              <div className="sl-row">
                <SubjectItem
                  name={s.name}
                  level="subject"
                  coverage={s.coverage.total ? s.coverage : undefined}
                  meta={s.coverage.total ? undefined : "No chapters yet"}
                  expanded={!closed.has(s.id)}
                  onClick={() => toggle(s.id)}
                />
                <EditToggle name={s.name} open={editing === s.id} onClick={() => toggleEdit(s.id)} />
              </div>
              {editing === s.id && <RowEditor kind="subject" id={s.id} name={s.name} onClose={() => setEditing(null)} />}
              {!closed.has(s.id) && (
                <div className="sb-subject-children">
                  {s.chapters.map((c) => (
                    <div key={c.id}>
                      <div className="sl-row">
                        <SubjectItem
                          name={c.name}
                          level="chapter"
                          coverage={c.coverage.total ? c.coverage : undefined}
                          meta={c.coverage.total ? undefined : "No topics yet"}
                          expanded={!closed.has(c.id)}
                          onClick={() => toggle(c.id)}
                        />
                        <EditToggle name={c.name} open={editing === c.id} onClick={() => toggleEdit(c.id)} />
                      </div>
                      {editing === c.id && <RowEditor kind="chapter" id={c.id} name={c.name} onClose={() => setEditing(null)} />}
                      {!closed.has(c.id) && (
                        <div className="sb-subject-children">
                          {c.topics.map((t) => (
                            <TopicRow key={t.id} topic={t} level="topic" today={today} />
                          ))}
                          <AddForm kind="topic" parentId={c.id} label={`New topic in ${c.name}`} />
                        </div>
                      )}
                    </div>
                  ))}
                  <AddForm kind="chapter" parentId={s.id} label={`New chapter in ${s.name}`} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <AddForm kind="subject" label="New subject" />
    </div>
  );
}
