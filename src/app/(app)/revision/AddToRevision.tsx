"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { useAimWords } from "@/components/shell/useAimWords";
import { Select } from "@/components/ui";
import { cap, count as countOf } from "@/lib/aim-words";
import { daysBetween, type ISODate } from "@/lib/study-loop/dates";
import { reach } from "@/lib/study-loop/reach";
import { addToRevision } from "@/lib/study-loop/server/revision-actions";
import type { PickableChapter, PickableTopic, RevisionTableData } from "@/lib/study-loop/server/revision-table";
import { presetFor, SCHEDULE_PRESETS, scheduleError } from "@/lib/study-loop/revision-schedule";
import { SchedulePicker, type ScheduleChoice } from "./SchedulePicker";

/** A subject and topic to open the form with. Ones that are missing or gone fall back to the usual start. */
export interface RevisionPrefill {
  subjectId?: string;
  topicId?: string;
}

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
 * starts on the subject's last choice, and the one used becomes the subject's default. A prefilled topic comes picked
 * with its chapter open; if it is in revision already, adding it starts its schedule again.
 */
export function AddToRevision({
  data,
  initialSubjectId: usualSubjectId,
  prefill,
  onClose,
}: {
  data: RevisionTableData;
  initialSubjectId: string;
  prefill?: RevisionPrefill;
  onClose: () => void;
}) {
  const w = useAimWords();
  const id = useId();
  const toaster = useToaster();
  const formRef = useRef<HTMLFormElement>(null);
  const [start] = useState(() => {
    const chapter = prefill?.topicId ? data.chapters.find((c) => flatten(c.topics).some((t) => t.id === prefill.topicId)) : undefined;
    const topic = chapter && flatten(chapter.topics).find((t) => t.id === prefill?.topicId);
    const subject = chapter?.subjectId ?? data.subjects.find((s) => s.id === prefill?.subjectId)?.id;
    return { subjectId: subject ?? usualSubjectId, chapter, topic };
  });
  const initialSubjectId = start.subjectId;
  /** The prefilled topic, when it is in revision already: the one such topic that can be picked. */
  const again = start.topic?.inRevision ? start.topic : undefined;
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(start.topic ? [start.topic.id] : []));
  const [newTopic, setNewTopic] = useState("");
  // Chapters open like Syllabus: closed until clicked, but for the prefilled topic's.
  const [openChapters, setOpenChapters] = useState<Set<string>>(() => new Set(start.chapter ? [start.chapter.id] : []));
  useEffect(() => {
    if (start.topic) formRef.current?.querySelector(".rv-pick-topics input:checked:not(:disabled)")?.closest("li")?.scrollIntoView({ block: "nearest" });
  }, [start]);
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
    const res = await reach(addToRevision({
      subjectId,
      topicIds: [...picked].filter((id) => id !== again?.id),
      againTopicId: again && picked.has(again.id) ? again.id : undefined,
      newTopic,
      schedule,
    }));
    setSaving(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    const when = whenLabel(res.firstDueOn, data.today);
    toaster.show({
      tone: "success",
      title: `${countOf(res.added, w.topic)} added to ${w.review.page.toLowerCase()}.`,
      body: when ? `First ${w.review.one} ${when}.` : undefined,
    });
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!count) return toaster.show({ tone: "danger", title: `Pick at least one ${w.topic.one} to ${w.review.verb}.` });
    setScheduleTouched(true);
    if (scheduleProblem) return;
    void save(days as number[]);
  };

  return (
    <form ref={formRef} className="rv-add-form rv-pick" onSubmit={submit} aria-label={`Add ${w.topic.many} to ${w.review.page.toLowerCase()}`}>
      <div className="rv-pick-subject">
        <label className="rv-pick-label" htmlFor={`${id}-subject`}>
          {cap(w.subject.one)}
        </label>
        <Select
          id={`${id}-subject`}
          value={subjectId}
          options={data.subjects.map((s) => ({ value: s.id, label: s.name }))}
          onChange={changeSubject}
        />
      </div>

      <div className="rv-pick-list">
        {chapters.length === 0 && (
          <p className="rv-pick-empty">This {w.subject.one} has no {w.chapter.many} yet. Add one in {w.plan}, or type a new {w.topic.one} below.</p>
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
            againId={again?.id}
            toggle={toggle}
          />
        ))}
      </div>
      {again && picked.has(again.id) && (
        <p className="rv-pick-empty">
          {again.name} is already in revision. Adding it starts its schedule again from today, and the revisions you&rsquo;ve done stay.
        </p>
      )}

      <label className="rv-pick-new">
        <span className="rv-pick-label">Not in your {w.plan.toLowerCase()}?</span>
        <input
          type="text"
          maxLength={160}
          value={newTopic}
          onChange={(e) => setNewTopic(e.target.value)}
          placeholder={`Add a new ${w.topic.one}`}
          className="rv-field"
        />
      </label>

      <div className="rv-pick-sched">
        <span className="rv-pick-label">{w.review.page} schedule</span>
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

      <div className="rv-add-actions sb-sheet-actions">
        <button type="button" className="rv-cancel sb-sheet-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="rv-save sb-sheet-main" disabled={saving || !count}>
          {count > 1 ? `Add ${count} to ${w.review.page.toLowerCase()}` : `Add to ${w.review.page.toLowerCase()}`}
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
  againId,
  toggle,
}: {
  chapter: PickableChapter;
  expanded: boolean;
  onToggle: () => void;
  picked: Set<string>;
  /** A topic in revision that can be picked all the same. */
  againId?: string;
  toggle: (ids: string[], on: boolean) => void;
}) {
  const w = useAimWords();
  const bodyId = useId();
  const all = flatten(chapter.topics);
  const open = all.filter((t) => !t.inRevision || t.id === againId);
  const pickedHere = open.filter((t) => picked.has(t.id)).length;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <div className={expanded ? "rv-chapter is-open" : "rv-chapter"}>
      <button type="button" className="rv-chapter-head" aria-expanded={expanded} aria-controls={bodyId} onClick={onToggle}>
        <Chevron aria-hidden="true" />
        <span className="rv-chapter-name">{chapter.name}</span>
        <span className="rv-chapter-count">
          {pickedHere > 0 ? `${pickedHere} picked` : all.length === 0 ? `No ${w.topic.many}` : `${all.filter((t) => t.inRevision).length}/${all.length} in ${w.review.page.toLowerCase()}`}
        </span>
      </button>
      {expanded && (
        <div className="rv-chapter-body" id={bodyId}>
          {all.length === 0 ? (
            <p className="rv-pick-empty">No {w.topic.many} yet. Add them in {w.plan}, or type a new one below.</p>
          ) : (
            <>
              {open.length === 0 && <p className="rv-pick-empty">Everything here is in {w.review.page.toLowerCase()} already.</p>}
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
              <TopicList topics={chapter.topics} picked={picked} againId={againId} toggle={toggle} depth={0} />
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
  againId,
  toggle,
  depth,
}: {
  topics: PickableTopic[];
  picked: Set<string>;
  againId?: string;
  toggle: (ids: string[], on: boolean) => void;
  depth: number;
}) {
  if (!topics.length) return null;
  return (
    <ul className="rv-pick-topics" data-depth={depth}>
      {topics.map((t) => {
        const fixed = t.inRevision && t.id !== againId;
        return (
          <li key={t.id}>
            <label className={fixed ? "rv-pick-row is-in" : "rv-pick-row"}>
              <input
                type="checkbox"
                disabled={fixed}
                checked={fixed || picked.has(t.id)}
                onChange={(e) => toggle([t.id], e.target.checked)}
              />
              <span>{t.name}</span>
              {t.inRevision && <span className="rv-pick-tag">In revision</span>}
            </label>
            <TopicList topics={t.subtopics} picked={picked} againId={againId} toggle={toggle} depth={depth + 1} />
          </li>
        );
      })}
    </ul>
  );
}
