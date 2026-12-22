"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Select, type SelectOption } from "@/components/ui";
import type { FocusChoice } from "@/lib/study-loop/server/queries";

export interface FocusSetupValue {
  subjectId: string | null;
  topicId: string | null;
}

/** A subject's topics under their chapter names, after a "none" choice. Names come as "Chapter \u00b7 Topic". */
export function topicOptions(subject: FocusChoice | undefined, none: string): SelectOption[] {
  const topics = (subject?.topics ?? []).map((t) => {
    const [chapter, ...rest] = t.name.split(" \u00b7 ");
    return rest.length ? { value: t.id, label: rest.join(" \u00b7 "), group: chapter } : { value: t.id, label: t.name };
  });
  return [{ value: "", label: none }, ...topics];
}

/** Changes the subject and topic of the running session, without stopping the clock. Its length is the slot's. */
export function FocusSetup({
  choices,
  value,
  onSave,
  onCancel,
}: {
  choices: FocusChoice[];
  value: FocusSetupValue;
  onSave: (v: FocusSetupValue) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [v, setV] = useState(value);
  const subject = choices.find((c) => c.id === v.subjectId);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(v);
  };

  return (
    <form className="sl-setup" onSubmit={submit} aria-label="Session setup">
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-s`}>
          Subject
        </label>
        <Select
          id={`${id}-s`}
          value={v.subjectId ?? ""}
          options={[{ value: "", label: choices.length ? "No subject" : "No subjects yet" }, ...choices.map((c) => ({ value: c.id, label: c.name }))]}
          onChange={(s) => setV({ ...v, subjectId: s || null, topicId: null })}
        />
      </div>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-t`}>
          Topic
        </label>
        <Select
          id={`${id}-t`}
          value={v.topicId ?? ""}
          disabled={!subject?.topics.length}
          options={topicOptions(subject, subject?.topics.length ? "No topic" : "No topics in this subject")}
          onChange={(t) => setV({ ...v, topicId: t || null })}
        />
      </div>
      <div className="sl-editor-actions">
        <Button type="submit" variant="soft">
          Save
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
