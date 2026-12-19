"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { ScreenSpread } from "@/components/shell/Screen";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card, Dialog, EmptyState, Input, SubjectItem } from "@/components/ui";
import type { TopicStatus } from "@/components/ui/SubjectItem";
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

/** One-line add form: a labelled field and a soft Add button. Stays open after adding, for the next one. */
function AddForm({
  kind,
  parentId,
  label,
  onClose,
}: {
  kind: AddKind;
  parentId?: string;
  label: string;
  onClose?: () => void;
}) {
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
    <form className="sl-add" onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && onClose?.()}>
      <Input
        label={label}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={error}
        maxLength={160}
        autoComplete="off"
        autoFocus={!!onClose}
      />
      <Button type="submit" variant="soft" icon="plus" disabled={saving}>
        {saving ? "Adding\u2026" : "Add"}
      </Button>
      {onClose && (
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
      )}
    </form>
  );
}

/** A quiet "Add topic" button that opens the add form in place, so the tree isn't a wall of empty fields. */
function AddInline({ kind, parentId, parentName }: { kind: AddKind; parentId: string; parentName: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <AddForm kind={kind} parentId={parentId} label={`New ${kind} in ${parentName}`} onClose={() => setOpen(false)} />;
  return (
    <div className="sl-add-inline">
      <Button size="sm" variant="ghost" icon="plus" onClick={() => setOpen(true)} aria-label={`Add a ${kind} to ${parentName}`}>
        Add {kind}
      </Button>
    </div>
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
          <Button size="sm" variant="ghost" icon="check" onClick={() => void markDone()} disabled={pending} aria-label={`Mark ${topic.name} done`}>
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
          {editing && level === "topic" && <AddInline kind="subtopic" parentId={topic.id} parentName={topic.name} />}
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

  const tree = (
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
            <div key={s.id} className="sl-subject-block">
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
                          <AddInline kind="topic" parentId={c.id} parentName={c.name} />
                        </div>
                      )}
                    </div>
                  ))}
                  <AddInline kind="chapter" parentId={s.id} parentName={s.name} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <ScreenSpread
      main={tree}
      asideLabel="Syllabus overview"
      aside={
        <>
          <SyllabusSummary subjects={subjects} />
          <Card title="Add a subject" subtitle="Then add its chapters and topics in the tree.">
            <AddForm kind="subject" label="Subject name" />
          </Card>
          <StatusKey />
        </>
      }
    />
  );
}

function countTopics(subjects: SyllabusSubject[]) {
  const all: SyllabusTopic[] = [];
  const walk = (ts: SyllabusTopic[]) => ts.forEach((t) => (all.push(t), walk(t.subtopics)));
  subjects.forEach((s) => s.chapters.forEach((c) => walk(c.topics)));
  return {
    total: all.length,
    studied: all.filter((t) => t.status !== "not-started").length,
    due: all.filter((t) => t.status === "due").length,
  };
}

/** One sentence for the whole syllabus, in the editorial voice: facts in 800 inside a 500 line. */
function SyllabusSummary({ subjects }: { subjects: SyllabusSubject[] }) {
  if (!subjects.length) return null;
  const { total, studied, due } = countTopics(subjects);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return (
    <section className="sb-screen-section" aria-labelledby="syllabus-overview">
      <h2 id="syllabus-overview" className="sb-eyebrow">
        Overview
      </h2>
      <p className="sb-week">
        <strong>
          {studied} of {plural(total, "topic")}
        </strong>{" "}
        studied across {plural(subjects.length, "subject")}.{" "}
        {due > 0 ? (
          <>
            <strong>{plural(due, "revision")}</strong> due now.
          </>
        ) : (
          "No revisions due."
        )}
      </p>
      {due > 0 && (
        <Link className="sb-link" href="/revision">
          Open revision
        </Link>
      )}
    </section>
  );
}

const KEY: { status: TopicStatus; text: string }[] = [
  { status: "not-started", text: "You haven\u2019t studied it yet." },
  { status: "studied", text: "Studied; its revisions are scheduled." },
  { status: "due", text: "A revision round is due." },
  { status: "revised", text: "Every round so far is done." },
];

/** What the topic dots mean, once, beside the tree. */
function StatusKey() {
  return (
    <section className="sb-screen-section" aria-labelledby="syllabus-key">
      <h2 id="syllabus-key" className="sb-eyebrow">
        Topic status
      </h2>
      <ul className="sb-list sl-key">
        {KEY.map((k) => (
          <li key={k.status}>
            <SubjectItem name={k.text} level="topic" status={k.status} className="sl-key-row" />
          </li>
        ))}
      </ul>
    </section>
  );
}
