"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { ScreenSpread } from "@/components/shell/Screen";
import { useToaster } from "@/components/study-loop/Toaster";
import { AgendaItem, Button, Card, DeadlineRow, Dialog, EmptyState, Icon, Input } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { addDays, longDate } from "@/lib/study-loop/dates";
import { movePlanItem, setPlanItemStatus, startSession } from "@/lib/study-loop/server/actions";
import type { PlannerData } from "@/lib/study-loop/server/planner";
import { deletePlanItem, savePlanItem, setDayGoal, type BlockInput } from "@/lib/study-loop/server/planner-actions";
import type { FocusChoice } from "@/lib/study-loop/server/queries";
import { customPlan, pomodoroPlan } from "@/lib/study-loop/timer";
import type { AgendaEntry } from "@/lib/study-loop/today";

const KINDS = [
  ["session", "Study"],
  ["task", "Task"],
  ["break", "Break"],
] as const;

function SubjectTopicFields({
  choices,
  subjectId,
  topicId,
  onChange,
}: {
  choices: FocusChoice[];
  subjectId: string;
  topicId: string;
  onChange: (subjectId: string, topicId: string) => void;
}) {
  const id = useId();
  const subject = choices.find((c) => c.id === subjectId);
  return (
    <>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-s`}>
          Subject
        </label>
        <select id={`${id}-s`} className="sb-input" value={subjectId} onChange={(e) => onChange(e.target.value, "")}>
          <option value="">No subject</option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-t`}>
          Topic
        </label>
        <select
          id={`${id}-t`}
          className="sb-input"
          value={topicId}
          disabled={!subject?.topics.length}
          onChange={(e) => onChange(subjectId, e.target.value)}
        >
          <option value="">{subject?.topics.length ? "No topic" : "No topics in this subject"}</option>
          {subject?.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/** Add or edit a block on the day's timeline. */
function BlockForm({
  date,
  choices,
  entry,
  onDone,
  onCancel,
}: {
  date: string;
  choices: FocusChoice[];
  entry?: AgendaEntry;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const p = entry?.planItem;
  const [kind, setKind] = useState<BlockInput["kind"]>(p?.kind === "revision" ? "session" : (p?.kind ?? "session"));
  const [title, setTitle] = useState(p?.title ?? "");
  const [subjectId, setSubjectId] = useState(p?.subjectId ?? "");
  const [topicId, setTopicId] = useState(p?.topicId ?? "");
  const [startTime, setStartTime] = useState(p?.startTime?.slice(0, 5) ?? "");
  const [duration, setDuration] = useState(String(p?.durationMinutes ?? 50));
  const [note, setNote] = useState(p?.note ?? "");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await savePlanItem(
      {
        kind,
        title,
        note,
        planDate: date,
        startTime: startTime || null,
        durationMinutes: duration ? Number(duration) : null,
        subjectId: subjectId || null,
        topicId: topicId || null,
      },
      entry?.id,
    );
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setError(undefined);
    if (!entry) {
      setTitle("");
      setNote("");
      setStartTime("");
    }
    onDone();
  };

  return (
    <form className="sl-form" onSubmit={submit} aria-label={entry ? `Edit ${entry.title}` : "Add a block"}>
      <div className="sl-setup-technique" role="group" aria-label="Kind">
        {KINDS.map(([k, label]) => (
          <Button key={k} size="sm" variant="ghost" selected={kind === k} onClick={() => setKind(k)}>
            {label}
          </Button>
        ))}
      </div>
      <Input
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={error}
        maxLength={200}
        autoComplete="off"
        placeholder={kind === "break" ? "Walk, stretch, snack\u2026" : kind === "task" ? "Finish DPP 12\u2026" : "Electrostatics: capacitors\u2026"}
      />
      <div className="sl-form-row">
        <SubjectTopicFields
          choices={choices}
          subjectId={subjectId}
          topicId={topicId}
          onChange={(s, t) => {
            setSubjectId(s);
            setTopicId(t);
          }}
        />
      </div>
      <div className="sl-form-row">
        <Input label="Start time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} hint="Optional" />
        <Input label="Length (min)" type="number" min={1} max={720} value={duration} onChange={(e) => setDuration(e.target.value)} />
      </div>
      <Input label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} hint="One line, optional" />
      <div className="sl-editor-actions">
        <Button type="submit" variant="soft" icon={entry ? undefined : "plus"} disabled={saving}>
          {saving ? "Saving\u2026" : entry ? "Save block" : "Add block"}
        </Button>
        {(entry || onCancel) && (
          <Button variant="ghost" onClick={onCancel ?? onDone}>
            {entry ? "Cancel" : "Close"}
          </Button>
        )}
      </div>
    </form>
  );
}

function GoalForm({ data }: { data: PlannerData }) {
  const toaster = useToaster();
  const [hours, setHours] = useState(String(data.goalMinutes / 60));
  const [error, setError] = useState<string>();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const minutes = Math.round(Number(hours) * 60);
    const res = await setDayGoal(data.date, minutes);
    if (!res.ok) return setError(res.error);
    setError(undefined);
    toaster.show({ tone: "success", title: `Goal set to ${formatMinutes(minutes)}.` });
  };
  return (
    <form className="sl-add sl-goal" onSubmit={save}>
      <Input
        label="Hours"
        type="number"
        min={0}
        max={24}
        step={0.25}
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        error={error}
      />
      <Button type="submit" variant="soft">
        Save goal
      </Button>
      {data.hasOwnGoal && (
        <Button
          variant="ghost"
          onClick={async () => {
            const res = await setDayGoal(data.date, null);
            if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
            setHours(String(data.usualGoalMinutes / 60));
          }}
        >
          Use usual goal
        </Button>
      )}
    </form>
  );
}

function TodoForm({ choices, onClose }: { choices: FocusChoice[]; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [error, setError] = useState<string>();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const res = await savePlanItem({ kind: "task", title, planDate: null, subjectId: subjectId || null, dueLocal: due || null });
    if (!res.ok) return setError(res.error);
    setError(undefined);
    setTitle("");
    setDue("");
  };
  return (
    <form className="sl-form" onSubmit={submit} aria-label="Add a to-do">
      <Input
        label="New to-do"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        error={error}
        maxLength={200}
        autoComplete="off"
        autoFocus
        placeholder="Physics lab report\u2026"
      />
      <div className="sl-form-row">
        <Input label="Deadline" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} hint="Optional" />
        <SubjectTopicFields choices={choices} subjectId={subjectId} topicId="" onChange={(s) => setSubjectId(s)} />
      </div>
      <div className="sl-editor-actions">
        <Button type="submit" variant="soft" icon="plus">
          Add to-do
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </form>
  );
}

/** A to-do with an optimistic checkbox: it flips at once and rolls back if saving fails. */
function TodoRow({ todo, onDelete }: { todo: PlannerData["todos"][number]; onDelete: () => void }) {
  const toaster = useToaster();
  const [status, setStatus] = useState(todo.status);
  const toggle = async () => {
    const before = status;
    const done = before !== "done";
    setStatus(done ? "done" : "upcoming");
    const res = await setPlanItemStatus(todo.id, done ? "done" : "planned");
    if (!res.ok) {
      setStatus(before);
      toaster.show({ tone: "danger", title: res.error });
    }
  };
  return (
    <li className="sl-row">
      <DeadlineRow title={todo.title} subject={todo.subject} due={todo.due} status={status} onToggle={() => void toggle()} className="sl-grow" />
      <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Delete ${todo.title}`}>
        Delete
      </Button>
    </li>
  );
}

export function PlannerView({ data }: { data: PlannerData }) {
  const router = useRouter();
  const toaster = useToaster();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [addingTodo, setAddingTodo] = useState(false);
  const isToday = data.date === data.today;

  const start = async (a: AgendaEntry) => {
    const p = a.planItem;
    const minutes = p.durationMinutes ?? 0;
    const res = await startSession({
      technique: p.kind !== "break" && !minutes ? "pomodoro" : "custom",
      segments: p.kind === "break" ? [{ kind: "break", minutes: minutes || 5 }] : minutes ? customPlan(minutes) : pomodoroPlan(),
      subjectId: p.subjectId,
      topicId: p.topicId,
      planItemId: isToday ? p.id : null,
    });
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    router.push("/today");
  };

  const status = async (a: AgendaEntry, s: "done" | "skipped" | "later") => {
    const res = s === "later" ? await movePlanItem(a.id) : await setPlanItemStatus(a.id, s);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({ tone: "success", title: s === "done" ? "Marked done." : s === "skipped" ? "Skipped." : "Moved to the next day.", body: a.title });
  };

  const remove = async () => {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    const res = await deletePlanItem(target.id);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({ tone: "success", title: `${target.title} deleted.` });
  };

  const prev = addDays(data.date, -1);
  const next = addDays(data.date, 1);
  const openTodos = data.todos.filter((t) => t.status !== "done").length;
  const showBlockForm = adding || data.agenda.length === 0;

  const main = (
    <>
      <nav className="sl-daynav" aria-label="Day">
        <Link className="sb-btn sb-btn-ghost sb-btn-sm sl-daynav-btn" href={`/planner?date=${prev}`} aria-label="Previous day">
          <Icon name="chevron" size={16} className="sl-flip" />
        </Link>
        <h2 className="sl-daynav-date" aria-live="polite">
          {isToday && <span className="sb-eyebrow">Today</span>}
          {longDate(data.date)}
        </h2>
        <Link className="sb-btn sb-btn-ghost sb-btn-sm sl-daynav-btn" href={`/planner?date=${next}`} aria-label="Next day">
          <Icon name="chevron" size={16} />
        </Link>
        {!isToday && (
          <Link className="sb-link sl-daynav-today" href="/planner">
            Back to today
          </Link>
        )}
      </nav>

      <section className="sb-screen-section">
        <div className="sb-zone-head">
          <h2 className="sb-eyebrow">
            {data.agenda.length ? `Plan \u00b7 ${data.agenda.length} ${data.agenda.length === 1 ? "block" : "blocks"}` : "Plan"}
          </h2>
          {!showBlockForm && (
            <Button size="sm" variant="soft" icon="plus" onClick={() => setAdding(true)}>
              Add block
            </Button>
          )}
        </div>
        {data.agenda.length ? (
          <ol className="sb-list">
            {data.agenda.map((a) => {
              const { id, planItem, ...props } = a;
              void planItem;
              return (
                <AgendaItem
                  key={id}
                  {...props}
                  onStart={() => void start(a)}
                  onComplete={() => void status(a, "done")}
                  onSkip={() => void status(a, "skipped")}
                  onReschedule={() => void status(a, "later")}
                />
              );
            })}
          </ol>
        ) : (
          <EmptyState icon="calendar" title="Nothing planned for this day" body="Add a study block, a task or a break below. Blocks with a start time line up on the timeline." />
        )}
        {showBlockForm && (
          <Card title="Add a block" subtitle="A study session, a task or a break on this day.">
            <BlockForm
              date={data.date}
              choices={data.choices}
              onDone={() => undefined}
              onCancel={data.agenda.length ? () => setAdding(false) : undefined}
            />
          </Card>
        )}
        {data.agenda.length > 0 && (
          <details className="sb-disclosure">
            <summary>
              Edit or delete blocks
              <Icon name="chevron" size={16} />
            </summary>
            <ul className="sb-list sl-edit-list">
              {data.agenda.map((a) => (
                <li key={a.id}>
                  <div className="sl-row">
                    <span className="sl-row-title">
                      {a.time && <span className="sl-row-time">{a.time}</span>}
                      {a.title}
                    </span>
                    <Button size="sm" variant="ghost" selected={editing === a.id} onClick={() => setEditing(editing === a.id ? null : a.id)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setDeleting({ id: a.id, title: a.title })}>
                      Delete
                    </Button>
                  </div>
                  {editing === a.id && <BlockForm date={data.date} choices={data.choices} entry={a} onDone={() => setEditing(null)} />}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </>
  );

  const aside = (
    <>
      <Card
        title="Study goal"
        subtitle={`${isToday ? "How long you want to study today." : `How long you want to study on ${longDate(data.date)}.`} ${
          data.hasOwnGoal ? `Your usual goal is ${formatMinutes(data.usualGoalMinutes)}.` : "This is your usual goal."
        }`}
      >
        <GoalForm key={data.date} data={data} />
      </Card>
      <Card
        title="To-dos and deadlines"
        subtitle={openTodos ? `${openTodos} open` : "Nothing open"}
        action={
          !addingTodo && (
            <Button size="sm" variant="soft" icon="plus" onClick={() => setAddingTodo(true)}>
              Add to-do
            </Button>
          )
        }
      >
        <div className="sl-group">
          {data.todos.length ? (
            <ul className="sb-list sl-todos">
              {data.todos.map((t) => (
                <TodoRow key={`${t.id}:${t.status}`} todo={t} onDelete={() => setDeleting({ id: t.id, title: t.title })} />
              ))}
            </ul>
          ) : (
            !addingTodo && <p className="sb-hint">No to-dos yet. Give one a deadline to see it counted down.</p>
          )}
          {addingTodo && <TodoForm choices={data.choices} onClose={() => setAddingTodo(false)} />}
        </div>
      </Card>
    </>
  );

  return (
    <>
      <ScreenSpread main={main} aside={aside} asideLabel="Goal and to-dos" />
      <Dialog
        open={deleting != null}
        title={`Delete ${deleting?.title ?? "this"}?`}
        body={"It\u2019s removed from your plan. This can\u2019t be undone."}
        cancelLabel="Keep it"
        confirmLabel="Delete"
        tone="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
