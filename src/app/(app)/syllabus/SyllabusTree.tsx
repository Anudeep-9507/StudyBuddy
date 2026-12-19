"use client";

import { useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, EmptyState, Input, SubjectItem } from "@/components/ui";
import { relativeDay } from "@/lib/study-loop/dates";
import { completeTopic, undoCompleteTopic } from "@/lib/study-loop/server/actions";
import type { SyllabusSubject, SyllabusTopic } from "@/lib/study-loop/server/syllabus";
import { addSyllabusItem, type AddKind } from "@/lib/study-loop/server/syllabus-actions";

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
      <Button type="submit" size="md" variant="soft" icon="plus" disabled={saving}>
        Add
      </Button>
    </form>
  );
}

function TopicRow({ topic, level, today }: { topic: SyllabusTopic; level: "topic" | "subtopic"; today: string }) {
  const toaster = useToaster();
  const [pending, setPending] = useState(false);
  const [optimistic, setOptimistic] = useState<SyllabusTopic["status"] | null>(null);
  const status = optimistic ?? topic.status;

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
      body: res.firstDueOn ? `First revision ${relativeDay(res.firstDueOn, today)}, ${res.rounds} in all.` : undefined,
      action: (
        <Button
          size="sm"
          variant="ghost"
          onClick={async () => {
            toaster.dismiss();
            const undo = await undoCompleteTopic(topic.id);
            if (!undo.ok) toaster.show({ tone: "danger", title: undo.error });
          }}
        >
          Undo
        </Button>
      ),
    });
  };

  const row = (
    <div className="sl-row">
      <SubjectItem name={topic.name} level={level} status={status} />
      {status === "not-started" && (
        <Button size="sm" variant="soft" icon="check" onClick={() => void markDone()} disabled={pending} aria-label={`Mark ${topic.name} done`}>
          Mark done
        </Button>
      )}
    </div>
  );
  if (!topic.subtopics.length) return row;
  return (
    <div>
      {row}
      <div className="sb-subject-children">
        {topic.subtopics.map((s) => (
          <TopicRow key={s.id} topic={s} level="subtopic" today={today} />
        ))}
      </div>
    </div>
  );
}

export function SyllabusTree({ subjects, today }: { subjects: SyllabusSubject[]; today: string }) {
  // Everything starts open, so a newly added subject or chapter is ready for its first topic.
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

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
            <SubjectItem
              key={s.id}
              name={s.name}
              level="subject"
              coverage={s.coverage.total ? s.coverage : undefined}
              meta={s.coverage.total ? undefined : "No chapters yet"}
              expanded={!closed.has(s.id)}
              onClick={() => toggle(s.id)}
            >
              {s.chapters.map((c) => (
                <SubjectItem
                  key={c.id}
                  name={c.name}
                  level="chapter"
                  coverage={c.coverage.total ? c.coverage : undefined}
                  meta={c.coverage.total ? undefined : "No topics yet"}
                  expanded={!closed.has(c.id)}
                  onClick={() => toggle(c.id)}
                >
                  {c.topics.map((t) => (
                    <TopicRow key={t.id} topic={t} level="topic" today={today} />
                  ))}
                  <AddForm kind="topic" parentId={c.id} label={`New topic in ${c.name}`} />
                </SubjectItem>
              ))}
              <AddForm kind="chapter" parentId={s.id} label={`New chapter in ${s.name}`} />
            </SubjectItem>
          ))}
        </div>
      )}
      <AddForm kind="subject" label="New subject" />
    </div>
  );
}
