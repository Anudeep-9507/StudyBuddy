"use client";

import { useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { daysBetween, type ISODate } from "@/lib/study-loop/dates";
import { addToRevision } from "@/lib/study-loop/server/revision-actions";
import type { PickableTopic, RevisionTableData } from "@/lib/study-loop/server/revision-table";
import { ScheduleDialog } from "./ScheduleDialog";

/** Every topic and subtopic of a list, flattened. */
const flatten = (topics: PickableTopic[]): PickableTopic[] => topics.flatMap((t) => [t, ...flatten(t.subtopics)]);

function whenLabel(date: string | null, today: ISODate): string | null {
  if (!date) return null;
  const d = daysBetween(today, date as ISODate);
  if (d <= 0) return "today";
  return d === 1 ? "tomorrow" : `in ${d} days`;
}

/**
 * Add to revision: pick a subject, then the chapters' topics to revise. The first time a subject is added, the
 * student picks its revision schedule.
 */
export function AddToRevision({
  data,
  initialSubjectId,
  onClose,
}: {
  data: RevisionTableData;
  initialSubjectId: string;
  onClose: () => void;
}) {
  const toaster = useToaster();
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [newTopic, setNewTopic] = useState("");
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);

  const subject = data.subjects.find((s) => s.id === subjectId);
  const chapters = data.chapters.filter((c) => c.subjectId === subjectId);
  const count = picked.size + (newTopic.trim() ? 1 : 0);

  const changeSubject = (id: string) => {
    setSubjectId(id);
    setPicked(new Set());
  };

  const toggle = (ids: string[], on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const save = async (schedule?: number[]) => {
    setSaving(true);
    const res = await addToRevision({ subjectId, topicIds: [...picked], newTopic, schedule });
    setSaving(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    setAsking(false);
    const when = whenLabel(res.firstDueOn, data.today);
    toaster.show({
      tone: "success",
      title: res.added === 1 ? "1 topic added to revision." : `${res.added} topics added to revision.`,
      body: when ? `First revision ${when}.` : undefined,
    });
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!count) return toaster.show({ tone: "danger", title: "Pick at least one topic to revise." });
    if (!subject?.ladder) return setAsking(true);
    void save();
  };

  return (
    <form className="rv-add-form rv-pick" onSubmit={submit} aria-label="Add topics to revision">
      <div className="rv-pick-top">
        <label className="rv-pick-subject">
          <span className="rv-pick-label">Subject</span>
          <select
            name="subject"
            className="rv-field rv-field-subject"
            value={subjectId}
            onChange={(e) => changeSubject(e.target.value)}
          >
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {subject?.ladder && (
          <span className="rv-pick-ladder">Revises on {subject.ladder.map((d) => `Day ${d}`).join(", ")}</span>
        )}
      </div>

      <div className="rv-pick-list">
        {chapters.length === 0 && (
          <p className="rv-pick-empty">This subject has no chapters yet. Add one in Syllabus, or type a new topic below.</p>
        )}
        {chapters.map((c) => {
          const all = flatten(c.topics);
          const open = all.filter((t) => !t.inRevision);
          const pickedHere = open.filter((t) => picked.has(t.id)).length;
          return (
            <fieldset key={c.id} className="rv-pick-chapter">
              <legend className="rv-pick-chapter-head">
                <label className="rv-pick-row rv-pick-chapter-name">
                  <input
                    type="checkbox"
                    disabled={!open.length}
                    checked={open.length > 0 && pickedHere === open.length}
                    ref={(el) => {
                      if (el) el.indeterminate = pickedHere > 0 && pickedHere < open.length;
                    }}
                    onChange={(e) =>
                      toggle(
                        open.map((t) => t.id),
                        e.target.checked,
                      )
                    }
                  />
                  <span>{c.name}</span>
                  <span className="rv-pick-count">
                    {all.length === 0 ? "No topics" : `${all.length - open.length}/${all.length} in revision`}
                  </span>
                </label>
              </legend>
              <TopicList topics={c.topics} picked={picked} toggle={toggle} depth={0} />
            </fieldset>
          );
        })}
      </div>

      <label className="rv-pick-new">
        <span className="rv-pick-label">Not in your syllabus?</span>
        <input
          type="text"
          maxLength={160}
          value={newTopic}
          onChange={(e) => setNewTopic(e.target.value)}
          placeholder="Add a new topic (e.g. Aldol Condensation)"
          className="rv-field"
        />
      </label>

      <div className="rv-add-actions">
        <button type="button" className="rv-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="rv-save" disabled={saving || !count}>
          {count > 1 ? `Add ${count} to revision` : "Add to revision"}
        </button>
      </div>

      {asking && subject && (
        <ScheduleDialog subject={subject.name} saving={saving} onConfirm={(days) => void save(days)} onCancel={() => setAsking(false)} />
      )}
    </form>
  );
}

function TopicList({
  topics,
  picked,
  toggle,
  depth,
}: {
  topics: PickableTopic[];
  picked: Set<string>;
  toggle: (ids: string[], on: boolean) => void;
  depth: number;
}) {
  if (!topics.length) return null;
  return (
    <ul className="rv-pick-topics" data-depth={depth}>
      {topics.map((t) => (
        <li key={t.id}>
          <label className={t.inRevision ? "rv-pick-row is-in" : "rv-pick-row"}>
            <input
              type="checkbox"
              disabled={t.inRevision}
              checked={t.inRevision || picked.has(t.id)}
              onChange={(e) => toggle([t.id], e.target.checked)}
            />
            <span>{t.name}</span>
            {t.inRevision && <span className="rv-pick-tag">In revision</span>}
          </label>
          <TopicList topics={t.subtopics} picked={picked} toggle={toggle} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}
