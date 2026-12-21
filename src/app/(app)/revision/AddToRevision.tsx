"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { daysBetween, type ISODate } from "@/lib/study-loop/dates";
import { addToRevision } from "@/lib/study-loop/server/revision-actions";
import type { PickableChapter, PickableTopic, RevisionTableData } from "@/lib/study-loop/server/revision-table";
import { presetFor, SCHEDULE_PRESETS, scheduleError } from "@/lib/study-loop/revision-schedule";
import { SchedulePicker, type ScheduleChoice } from "./SchedulePicker";

/** Every topic and subtopic of a list, flattened. */
const flatten = (topics: PickableTopic[]): PickableTopic[] => topics.flatMap((t) => [t, ...flatten(t.subtopics)]);

function whenLabel(date: string | null, today: ISODate): string | null {
  if (!date) return null;
  const d = daysBetween(today, date as ISODate);
  if (d <= 0) return "today";
  return d === 1 ? "tomorrow" : `in ${d} days`;
}

/**
 * Add to revision: pick a subject, then the chapters' topics to revise, then the revision schedule. The schedule
 * starts on the subject's last choice, and the one used becomes the subject's default.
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
  // Chapters open like Syllabus: closed until clicked.
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // The schedule starts on the subject's last choice; Balanced the first time.
  const defaultsFor = (id: string): { choice: ScheduleChoice; custom: (number | null)[] } => {
    const ladder = data.subjects.find((s) => s.id === id)?.ladder ?? null;
    if (!ladder) return { choice: "balanced", custom: [1, 3, 7] };
    return { choice: presetFor(ladder) ?? "custom", custom: [...ladder] };
  };
  const [choice, setChoice] = useState<ScheduleChoice>(() => defaultsFor(initialSubjectId).choice);
  const [custom, setCustom] = useState<(number | null)[]>(() => defaultsFor(initialSubjectId).custom);
  const [scheduleTouched, setScheduleTouched] = useState(false);

  const days = choice === "custom" ? custom : [...(SCHEDULE_PRESETS.find((p) => p.id === choice)?.days ?? [])];
  const scheduleProblem = scheduleError(days);
  const chapters = data.chapters.filter((c) => c.subjectId === subjectId);
  const count = picked.size + (newTopic.trim() ? 1 : 0);

  const changeSubject = (id: string) => {
    setSubjectId(id);
    setPicked(new Set());
    setOpenChapters(new Set());
    const d = defaultsFor(id);
    setChoice(d.choice);
    setCustom(d.custom);
    setScheduleTouched(false);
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

  const save = async (schedule: number[]) => {
    setSaving(true);
    const res = await addToRevision({ subjectId, topicIds: [...picked], newTopic, schedule });
    setSaving(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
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
    setScheduleTouched(true);
    if (scheduleProblem) return;
    void save(days as number[]);
  };

  return (
    <form className="rv-add-form rv-pick" onSubmit={submit} aria-label="Add topics to revision">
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

      <div className="rv-pick-list">
        {chapters.length === 0 && (
          <p className="rv-pick-empty">This subject has no chapters yet. Add one in Syllabus, or type a new topic below.</p>
        )}
        {chapters.map((c) => (
          <ChapterPick
            key={c.id}
            chapter={c}
            expanded={openChapters.has(c.id)}
            onToggle={() =>
              setOpenChapters((o) => {
                const next = new Set(o);
                if (next.has(c.id)) next.delete(c.id);
                else next.add(c.id);
                return next;
              })
            }
            picked={picked}
            toggle={toggle}
          />
        ))}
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

      <div className="rv-pick-sched">
        <span className="rv-pick-label">Revision schedule</span>
        <SchedulePicker
          choice={choice}
          custom={custom}
          onChoice={setChoice}
          onCustom={setCustom}
        />
        {scheduleTouched && scheduleProblem && (
          <p className="rv-sched-error" role="alert">
            {scheduleProblem}
          </p>
        )}
      </div>

      <div className="rv-add-actions">
        <button type="button" className="rv-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="rv-save" disabled={saving || !count}>
          {count > 1 ? `Add ${count} to revision` : "Add to revision"}
        </button>
      </div>

    </form>
  );
}

/** A chapter as a dropdown, like Syllabus: its name and how many topics are in revision; open to pick topics. */
function ChapterPick({
  chapter,
  expanded,
  onToggle,
  picked,
  toggle,
}: {
  chapter: PickableChapter;
  expanded: boolean;
  onToggle: () => void;
  picked: Set<string>;
  toggle: (ids: string[], on: boolean) => void;
}) {
  const bodyId = useId();
  const all = flatten(chapter.topics);
  const open = all.filter((t) => !t.inRevision);
  const pickedHere = open.filter((t) => picked.has(t.id)).length;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <div className={expanded ? "rv-chapter is-open" : "rv-chapter"}>
      <button type="button" className="rv-chapter-head" aria-expanded={expanded} aria-controls={bodyId} onClick={onToggle}>
        <Chevron aria-hidden="true" />
        <span className="rv-chapter-name">{chapter.name}</span>
        <span className="rv-chapter-count">
          {pickedHere > 0 ? `${pickedHere} picked` : all.length === 0 ? "No topics" : `${all.length - open.length}/${all.length} in revision`}
        </span>
      </button>
      {expanded && (
        <div className="rv-chapter-body" id={bodyId}>
          {all.length === 0 ? (
            <p className="rv-pick-empty">No topics yet. Add them in Syllabus.</p>
          ) : (
            <>
              {open.length > 1 && (
                <label className="rv-pick-row rv-pick-all">
                  <input
                    type="checkbox"
                    checked={pickedHere === open.length}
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
                  <span>Select all</span>
                </label>
              )}
              <TopicList topics={chapter.topics} picked={picked} toggle={toggle} depth={0} />
            </>
          )}
        </div>
      )}
    </div>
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
