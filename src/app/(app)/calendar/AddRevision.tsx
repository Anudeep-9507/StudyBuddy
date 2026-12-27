"use client";

import { useAimWords } from "@/components/shell/useAimWords";
import { cap } from "@/lib/aim-words";
import { useId, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Select } from "@/components/ui";
import { repLabel, shortDay, type CalendarEntry } from "@/lib/study-loop/calendar";
import type { ISODate } from "@/lib/study-loop/dates";
import { DEFAULT_LADDER } from "@/lib/study-loop/ladder";
import { reach } from "@/lib/study-loop/reach";
import { scheduleRevisions } from "@/lib/study-loop/server/calendar-actions";
import type { CalendarData } from "@/lib/study-loop/server/calendar";

/** The Add revision form, in a modal: pick a subject, then the topics to revise on the selected day. */
export function AddRevision({
  data,
  entries,
  date,
  initialSubjectId,
  onClose,
}: {
  data: CalendarData;
  entries: CalendarEntry[];
  date: ISODate;
  initialSubjectId: string;
  onClose: () => void;
}) {
  const w = useAimWords();
  const { subjects } = data;
  const id = useId();
  const toaster = useToaster();
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [round, setRound] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [newTopic, setNewTopic] = useState("");
  const [busy, setBusy] = useState(false);

  const ladder = subjects.find((s) => s.id === subjectId)?.ladder ?? DEFAULT_LADDER;
  const topics = data.topics.filter((t) => t.subjectId === subjectId);
  /** Where each topic already has the chosen repetition. */
  const atRound = new Map(entries.filter((e) => e.round === round).map((e) => [e.topicId, e]));
  const chosen = topics.filter((t) => picked.has(t.id) && !atRound.get(t.id)?.done);
  const count = chosen.length + (newTopic.trim() ? 1 : 0);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!count || busy) return;
    setBusy(true);
    const res = await reach(scheduleRevisions({ subjectId, topicIds: chosen.map((t) => t.id), newTopic, round, date }));
    setBusy(false);
    if (!res.ok) {
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    toaster.show({
      tone: "success",
      title: `${res.scheduled} ${res.scheduled === 1 ? w.topic.one : w.topic.many} scheduled for ${shortDay(date)}`,
      body: res.moved ? `${res.moved} moved from another day.` : undefined,
    });
    onClose();
  };

  return (
    <form className="stc-add" onSubmit={(e) => void submit(e)} aria-label={`Add ${w.review.one}`}>
      <div className="stc-add-row2">
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-subject`}>
            {cap(w.subject.one)}
          </label>
          <Select
            id={`${id}-subject`}
            value={subjectId}
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => {
              setSubjectId(v);
              // The other subject's schedule may have fewer repetitions.
              setRound((r) => Math.min(r, subjects.find((s) => s.id === v)?.ladder.length ?? r));
              setPicked(new Set());
            }}
          />
        </div>
        <div className="sb-field">
          <label className="sb-label" htmlFor={`${id}-round`}>
            Repetition
          </label>
          <Select
            id={`${id}-round`}
            value={String(round)}
            options={ladder.map((_, i) => ({ value: String(i + 1), label: repLabel(i + 1, ladder) }))}
            onChange={(v) => setRound(Number(v))}
          />
        </div>
      </div>

      {topics.length ? (
        <div className="stc-topics" role="group" aria-label="Topics to revise" tabIndex={0}>
          {topics.map((t, i) => {
            const at = atRound.get(t.id);
            const tag = !at ? null : at.done ? cap(w.review.done) : at.date === date ? "On this day" : `Moves from ${shortDay(at.date)}`;
            const locked = !!at && (at.done || at.date === date);
            return (
              <div key={t.id}>
                {t.chapter !== topics[i - 1]?.chapter && <p className="stc-topics-chapter">{t.chapter}</p>}
                <label className={`stc-topic${t.sub ? " is-sub" : ""}${locked ? " is-locked" : ""}`}>
                  <input
                    type="checkbox"
                    className="sb-check"
                    disabled={locked}
                    checked={!locked && picked.has(t.id)}
                    onChange={(e) => {
                      const next = new Set(picked);
                      if (e.target.checked) next.add(t.id);
                      else next.delete(t.id);
                      setPicked(next);
                    }}
                  />
                  <span className="stc-topic-name">{t.name}</span>
                  {tag && <span className="stc-topic-tag">{tag}</span>}
                </label>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="stc-topics-none">No {w.topic.many} in this {w.subject.one} yet. Type the first one below.</p>
      )}

      <input
        className="sb-input"
        type="text"
        maxLength={160}
        placeholder={`Add ${w.topic.a} ${w.topic.one} that isn\u2019t listed`}
        aria-label={`New ${w.topic.one} name`}
        autoComplete="off"
        value={newTopic}
        onChange={(e) => setNewTopic(e.target.value)}
      />
      <div className="stc-add-row sb-sheet-actions">
        <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy || !count}>
          {count > 1 ? `Add ${count} ${w.review.many}` : `Add ${w.review.one}`}
        </Button>
      </div>
    </form>
  );
}
