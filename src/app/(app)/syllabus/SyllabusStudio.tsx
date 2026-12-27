"use client";

import { Check, ChevronDown, ChevronRight, FolderPlus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { reach } from "@/lib/study-loop/reach";
import { playTimerSound } from "@/lib/study-loop/timer-sounds";
import { useToaster } from "@/components/study-loop/Toaster";
import { AddSubjectModal } from "@/components/syllabus/AddSubjectModal";
import { useEmptyPage } from "@/components/buddy/useEmptyPage";
import { Button, Dialog, EmptyState, Modal } from "@/components/ui";
import { ClickWord } from "@/components/ui/ClickWord";
import { useAimWords } from "@/components/shell/useAimWords";
import { cap, count, type AimWords } from "@/lib/aim-words";
import { cx } from "@/lib/cx";
import { isPhone } from "@/lib/phone";
import { relativeDay } from "@/lib/study-loop/dates";
import { completeTopic, startTopic, undoCompleteTopic } from "@/lib/study-loop/server/actions";
import type { SyllabusChapter, SyllabusSubject, SyllabusTopic, TopicProgress } from "@/lib/study-loop/server/syllabus";
import { addSyllabusItem, deleteSyllabusItem, renameSyllabusItem, type ItemKind } from "@/lib/study-loop/server/syllabus-actions";

/** Subject colours, in order: brand, streak, sky, success (as in the design). */
const COLORS = ["var(--primary)", "var(--streak)", "var(--sky)", "var(--success)"];
const colorOf = (i: number) => ({ "--sy-color": COLORS[i % COLORS.length] }) as CSSProperties;

type Filter = "all" | TopicProgress;
const filters = (w: AimWords): { id: Filter; label: string }[] => [
  { id: "all", label: "All" },
  { id: "todo", label: w.todo },
  { id: "in-progress", label: "In Progress" },
  { id: "done", label: w.done },
];

/** Topics whose new progress shows before the server has it. */
type Pending = Record<string, TopicProgress>;
const NOTHING_PENDING: Pending = {};

const pct = (done: number, total: number) => (total === 0 ? 0 : Math.round((done / total) * 100));

function stats(chapters: SyllabusChapter[]) {
  let total = 0;
  let done = 0;
  for (const c of chapters) {
    total += c.topics.length;
    done += c.topics.filter((t) => t.progress === "done").length;
  }
  return { total, done, pct: pct(done, total) };
}

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", timeZone: "UTC" });
function examLine(s: SyllabusSubject) {
  if (s.examLabel) return s.examLabel;
  if (s.examDate) return `Exam · ${shortDate.format(new Date(`${s.examDate}T00:00:00Z`))}`;
  return "Self-paced";
}

/** "Ch 2 · Stereochemistry" for a new chapter, unless the student already numbered it. */
function chapterTitle(raw: string, n: number) {
  const title = raw.trim();
  return /^ch(apter)?\.?\s*\d/i.test(title) ? title : `Ch ${n} · ${title}`;
}

/** A subject, chapter or topic being renamed or deleted. */
type Item = { kind: ItemKind; id: string; name: string };

const deleteBody = (kind: ItemKind, w: AimWords) =>
  ({
    subject: `Its ${w.chapter.many}, ${w.topic.many} and ${w.review.many} are deleted too.`,
    chapter: `Its ${w.topic.many} and their ${w.review.many} are deleted too.`,
    topic: `Its smaller ${w.topic.many} and ${w.review.many} are deleted too.`,
  })[kind] + " This can\u2019t be undone.";

export function SyllabusStudio({ subjects, today, belowSubjects }: {
  subjects: SyllabusSubject[];
  today: string;
  /** Sits under the subjects: the test tracker, or the question whether the student takes tests. */
  belowSubjects?: ReactNode;
}) {
  const toaster = useToaster();
  const w = useAimWords();
  useEmptyPage("syllabus", !subjects.length);
  const [activeId, setActiveId] = useState<string | null>(subjects[0]?.id ?? null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [addingSubject, setAddingSubject] = useState(false);
  const [addingChapter, setAddingChapter] = useState(false);
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  // Held until the refreshed syllabus is on screen, so a tick never falls back to its old state on the way.
  const [, startMarking] = useTransition();
  const [pending, setPending] = useOptimistic(NOTHING_PENDING, (now, next: Pending) => ({ ...now, ...next }));
  /** Phones only: the delete buttons stay away until the student asks to edit. */
  const [editing, setEditing] = useState(false);
  const subjectList = useRef<HTMLDivElement>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [renaming, setRenaming] = useState<Item | null>(null);

  // Apply optimistic progress before any counting, so bars move with the click.
  const view = subjects.map((s) => ({
    ...s,
    chapters: s.chapters.map((c) => ({
      ...c,
      topics: c.topics.map(function apply(t: SyllabusTopic): SyllabusTopic {
        return { ...t, progress: pending[t.id] ?? t.progress, subtopics: t.subtopics.map(apply) };
      }),
    })),
  }));
  const activeIndex = Math.max(0, view.findIndex((s) => s.id === activeId));
  const active = view[activeIndex];

  // On phones the subjects are a row that scrolls sideways, so a new pick has to come into view.
  const shownId = active?.id;
  useEffect(() => {
    if (isPhone()) subjectList.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [shownId]);

  const overall = stats(view.flatMap((s) => s.chapters));

  const isExpanded = (c: SyllabusChapter) => {
    const allDone = c.topics.length > 0 && c.topics.every((t) => t.progress === "done");
    return toggled.has(c.id) ? allDone : !allDone;
  };
  const toggleChapter = (id: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Shows `to` at once and keeps it there while `save` runs. A failed save falls back. */
  const mark = <R extends { ok: true } | { ok: false; error: string }>(id: string, to: TopicProgress, save: () => Promise<R>, onSaved?: (res: R & { ok: true }) => void) =>
    startMarking(async () => {
      setPending({ [id]: to });
      const res = await reach(save());
      if (res.ok) onSaved?.(res as R & { ok: true });
      else toaster.show({ tone: "danger", title: res.error });
    });

  /** To Study, then In progress, then Mastered, then back to To Study. */
  const cycle = (topic: SyllabusTopic) => {
    // Buddy hops over to the row that changed.
    const row = typeof document !== "undefined" ? document.activeElement : null;
    if (topic.progress === "todo") return mark(topic.id, "in-progress", () => startTopic(topic.id), () => emitBuddy("topic-started", { target: row }));
    if (topic.progress === "in-progress")
      return mark(topic.id, "done", () => completeTopic(topic.id), (res) => {
        toaster.show({
          tone: "success",
          title: `${topic.name}: ${w.done.toLowerCase()}.`,
          body: res.firstDueOn ? `Next ${w.review.one} ${relativeDay(res.firstDueOn, today)}.` : `Add it from the ${w.review.page} page when you\u2019re ready.`,
          action: (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                toaster.dismiss();
                mark(topic.id, "in-progress", async () => {
                  const undone = await undoCompleteTopic(topic.id);
                  return undone.ok ? startTopic(topic.id) : undone;
                });
              }}
            >
              Undo
            </Button>
          ),
        });
        emitBuddy("topic-done", { target: row });
        playTimerSound("tick");
      });
    return mark(topic.id, "todo", () => undoCompleteTopic(topic.id), () =>
      toaster.show({
        tone: "success",
        title: `${topic.name} moved back to ${w.todo}.`,
        body: `Its ${w.review.many} on the ${w.review.page} page are kept.`,
      }),
    );
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const { kind, id, name } = deleting;
    setDeleting(null);
    const res = await reach(deleteSyllabusItem(kind, id));
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    if (kind === "subject" && id === active?.id) setActiveId(view.find((s) => s.id !== id)?.id ?? null);
    toaster.show({ tone: "success", title: `${name} deleted.` });
  };

  const q = query.trim().toLowerCase();
  /** The chapters on show, with the topics that fit the filter and the search. */
  const matching = (active?.chapters ?? []).map((c) => {
    const named = !q || c.name.toLowerCase().includes(q);
    return {
      chapter: c,
      named,
      topics: c.topics.filter((t) => (filter === "all" || t.progress === filter) && (named || t.name.toLowerCase().includes(q))),
    };
  });
  const anyTopic = matching.some((c) => c.topics.length > 0);
  // A filter keeps the other chapters in place, a search leaves them out. With nothing to show at all, one message says so.
  const shown = matching.filter((c) => c.topics.length > 0 || (filter === "all" ? c.named && !c.chapter.topics.length : !q && anyTopic));

  return (
    <div className={cx("sy", editing && "is-editing")}>
      <div className="sy-head">
        <div className="sy-head-l">
          <h1 className="sy-title">{w.plan}</h1>
          <span className="sy-pill">
            {count(view.length, w.subject)} · {overall.pct}% covered
          </span>
        </div>
        <div className="sy-head-r">
          <div className="sy-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder={`Search ${w.topic.many} or ${w.chapter.many}...`}
              aria-label={`Search ${w.topic.many} or ${w.chapter.many}`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="button" className="sy-btn sy-btn-primary sy-btn-lg" onClick={() => setAddingSubject(true)}>
            <Plus aria-hidden="true" />
            <span>
              Add <span className="sy-add-word">{cap(w.subject.one)}</span>
            </span>
          </button>
        </div>
      </div>

      <div className="sy-grid">
        <div className="sy-side">
          <aside aria-label={cap(w.subject.many)} className="sy-card sy-subjects">
            <div className="sy-subjects-head">
              <h2 className="sy-eyebrow">{cap(w.subject.many)}</h2>
              <span className="sy-count">{view.length} active</span>
            </div>

            {view.length > 0 && (
              <div ref={subjectList} className="sy-subject-list">
                {view.map((s, i) => {
                  const st = stats(s.chapters);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className="sy-subject"
                      aria-current={s.id === active?.id ? "true" : undefined}
                      style={colorOf(i)}
                      onClick={() => {
                        setActiveId(s.id);
                        setAddingChapter(false);
                      }}
                    >
                      <span className="sy-row">
                        <span className="sy-row-l">
                          <span className="sy-dot" aria-hidden="true" />
                          <span className="sy-subject-name">{s.name}</span>
                        </span>
                        <span className="sy-subject-pct">{st.pct}%</span>
                      </span>
                      <span className="sy-track">
                        <span className="sy-fill" style={{ width: `${st.pct}%`, display: "block" }} />
                      </span>
                      <span className="sy-subject-foot">
                        <span>{count(s.chapters.length, w.chapter)}</span>
                        <span>
                          {st.done}/{st.total} {w.topic.many}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {view.length === 0 && <p className="sy-meta">Each {w.subject.one} lines up here with its progress.</p>}
          </aside>
          {belowSubjects}
        </div>

        <section aria-label={`${cap(w.chapter.many)} and ${w.topic.many}`} className="sy-detail">
          {!active ? (
            <div className="sy-card sy-empty">
              <h2>Your {w.plan.toLowerCase()} will appear here</h2>
              <p>
                Add {w.subject.a} {w.subject.one}, then its {w.chapter.many} and {w.topic.many}. <ClickWord /> {w.topic.a} {w.topic.one} circle as you start it and
                again when it&rsquo;s {w.done.toLowerCase()}. Add {w.topic.many} to {w.review.page.toLowerCase()} from the {w.review.page} page.
              </p>
              <button type="button" className="sy-btn sy-btn-primary sy-btn-lg" onClick={() => setAddingSubject(true)}>
                <Plus aria-hidden="true" />
                Add {cap(w.subject.one)}
              </button>
            </div>
          ) : (
            <>
              <ActiveSubject
                subject={active}
                index={activeIndex}
                filter={filter}
                onFilter={setFilter}
                adding={addingChapter}
                onAdding={setAddingChapter}
                editing={editing}
                onEditing={setEditing}
                onRename={() => setRenaming({ kind: "subject", id: active.id, name: active.name })}
                onDelete={() => setDeleting({ kind: "subject", id: active.id, name: active.name })}
              />
              {active.chapters.length === 0 ? (
                <EmptyState
                  title={`No ${w.chapter.many} yet`}
                  body={`Add the first ${w.chapter.one} of ${active.name}, then its ${w.topic.many}.`}
                  action={
                    <Button size="sm" variant="soft" icon="plus" onClick={() => setAddingChapter(true)}>
                      Add {w.chapter.one}
                    </Button>
                  }
                />
              ) : (
                !shown.length && (
                  <NothingShown
                    subject={active}
                    filter={filter}
                    query={query.trim()}
                    onClear={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  />
                )
              )}
              <div className="sy-chapters">
                {shown.map(({ chapter: c, topics }) => (
                  <ChapterCard
                    key={c.id}
                    chapter={c}
                    topics={topics}
                    expanded={isExpanded(c)}
                    onToggle={() => toggleChapter(c.id)}
                    onCycle={cycle}
                    onRename={(kind, id, name) => setRenaming({ kind, id, name })}
                    onDelete={(kind, id, name) => setDeleting({ kind, id, name })}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <AddSubjectModal
        open={addingSubject}
        onClose={() => setAddingSubject(false)}
        onAdded={(id) => {
          setActiveId(id);
          setAddingSubject(false);
        }}
      />

      <Modal open={!!renaming} title={renaming ? `Rename this ${w[renaming.kind].one}` : ""} size="sm" onClose={() => setRenaming(null)}>
        {renaming && <RenameForm item={renaming} onClose={() => setRenaming(null)} />}
      </Modal>

      <Dialog
        open={!!deleting}
        title={deleting ? `Delete ${deleting.name}?` : ""}
        body={deleting ? deleteBody(deleting.kind, w) : undefined}
        cancelLabel={deleting ? `Keep ${w[deleting.kind].one}` : "Cancel"}
        confirmLabel={deleting ? `Delete ${w[deleting.kind].one}` : "Delete"}
        tone="danger"
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

/** In place of the chapters when the filter or the search leaves nothing: what that means, and the way back. */
function NothingShown({ subject, filter, query, onClear }: { subject: SyllabusSubject; filter: Filter; query: string; onClear: () => void }) {
  const w = useAimWords();
  const label = filters(w).find((f) => f.id === filter)?.label;
  const hasTopics = subject.chapters.some((c) => c.topics.length > 0);
  const [title, body]: [string, ReactNode] = query
    ? [`No ${w.topic.many} match your search`, `Nothing in ${subject.name} matches \u201c${query}\u201d${filter === "all" ? "" : ` under ${label}`}.`]
    : !hasTopics
      ? [`No ${w.topic.many} yet`, `Open ${w.chapter.a} ${w.chapter.one} and add its first ${w.topic.one}.`]
      : filter === "todo"
        ? ["Nothing left to start", `Every ${w.topic.one} in ${subject.name} is started or ${w.done.toLowerCase()}.`]
        : filter === "in-progress"
          ? ["Nothing in progress", <><ClickWord /> {w.topic.a} {w.topic.one}&rsquo;s circle once when you start it, and it shows up here.</>]
          : [`Nothing ${w.done.toLowerCase()} yet`, <><ClickWord /> {w.topic.a} {w.topic.one}&rsquo;s circle again when you finish it, and it shows up here.</>];
  return (
    <EmptyState
      icon={query ? "search" : filter === "todo" && hasTopics ? "check" : "book"}
      title={title}
      body={body}
      action={
        <Button size="sm" variant="soft" onClick={onClear}>
          {query && filter === "all" ? "Clear search" : query ? "Clear search and filter" : `Show all ${w.chapter.many}`}
        </Button>
      }
    />
  );
}

function ActiveSubject({
  subject,
  index,
  filter,
  onFilter,
  adding,
  onAdding,
  editing,
  onEditing,
  onRename,
  onDelete,
}: {
  subject: SyllabusSubject;
  index: number;
  filter: Filter;
  onFilter: (f: Filter) => void;
  adding: boolean;
  onAdding: (open: boolean) => void;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const w = useAimWords();
  const st = stats(subject.chapters);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const res = await reach(addSyllabusItem(
      "chapter",
      // "Ch 3 · …" belongs to study plans; a milestone or a stage keeps the name as typed.
      w.chapter.one === "chapter" ? chapterTitle(title, subject.chapters.length + 1) : title.trim(),
      subject.id,
    ));
    setSaving(false);
    if (!res.ok) return setError(res.error);
    setError(undefined);
    setTitle("");
    onAdding(false);
  };

  return (
    <div className="sy-card sy-active" style={colorOf(index)}>
      <div className="sy-active-top">
        <div className="sy-active-id">
          <div className="sy-row-l" style={{ gap: 10 }}>
            <span className="sy-dot sy-dot-lg" aria-hidden="true" />
            <h2 className="sy-active-name">{subject.name}</h2>
          </div>
          <p className="sy-meta">
            {examLine(subject)} · {count(subject.chapters.length, w.chapter)}
          </p>
        </div>
        <div className="sy-active-actions">
          <button type="button" className="sy-btn sy-btn-quiet sy-edit" aria-pressed={editing} onClick={() => onEditing(!editing)}>
            {editing ? "Done" : "Edit"}
          </button>
          <button type="button" className="sy-trash sy-rename" aria-label={`Rename ${subject.name}`} aria-haspopup="dialog" onClick={onRename}>
            <Pencil aria-hidden="true" />
          </button>
          <button type="button" className="sy-trash" aria-label={`Delete ${subject.name}`} onClick={onDelete}>
            <Trash2 aria-hidden="true" />
          </button>
          <button type="button" className="sy-btn sy-btn-tint" aria-haspopup="dialog" onClick={() => onAdding(true)}>
            <FolderPlus aria-hidden="true" />
            Add {cap(w.chapter.one)}
          </button>
        </div>
      </div>

      <div className="sy-progress">
        <div className="sy-progress-labels">
          <span>
            {st.done} of {st.total} {w.topic.many} {w.done.toLowerCase()}
          </span>
          <span>{st.pct}%</span>
        </div>
        <div className="sy-track sy-track-lg">
          <div className="sy-fill" style={{ width: `${st.pct}%` }} />
        </div>
      </div>

      <div className="sy-filterbar">
        <div className="sy-filters" role="group" aria-label={`Filter ${w.topic.many}`}>
          {filters(w).map((f) => (
            <button key={f.id} type="button" className="sy-filter" aria-pressed={filter === f.id} onClick={() => onFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <span className="sy-hint"><ClickWord /> {w.topic.a} {w.topic.one} circle to update progress</span>
      </div>

      <Modal
        open={adding}
        title={`Add ${w.chapter.a} ${w.chapter.one}`}
        description={`It goes after the ${count(subject.chapters.length, w.chapter)} in ${subject.name}. Add its ${w.topic.many} once it\u2019s there.`}
        size="sm"
        onClose={() => {
          onAdding(false);
          setError(undefined);
        }}
      >
        <form className="sy-modal-form" onSubmit={submit}>
          <label className="sy-modal-field">
            <span className="sy-new-label">{cap(w.chapter.one)} title</span>
            <input
              className="sy-field"
              type="text"
              required
              maxLength={110}
              placeholder="e.g. Carbonyl Chemistry"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          {error && (
            <p className="sy-error" role="alert">
              {error}
            </p>
          )}
          <div className="sy-modal-actions sb-sheet-actions">
            <button type="button" className="sy-btn sy-btn-quiet sb-sheet-cancel" onClick={() => onAdding(false)}>
              Cancel
            </button>
            <button type="submit" className="sb-sheet-main sy-btn sy-btn-primary sy-btn-sm" style={{ padding: "0 16px" }} disabled={saving}>
              {saving ? "Saving\u2026" : `Save ${cap(w.chapter.one)}`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ChapterCard({
  chapter,
  topics,
  expanded,
  onToggle,
  onCycle,
  onRename,
  onDelete,
}: {
  chapter: SyllabusChapter;
  topics: SyllabusTopic[];
  expanded: boolean;
  onToggle: () => void;
  onCycle: (t: SyllabusTopic) => void;
  onRename: (kind: ItemKind, id: string, name: string) => void;
  onDelete: (kind: ItemKind, id: string, name: string) => void;
}) {
  const w = useAimWords();
  const done = chapter.topics.filter((t) => t.progress === "done").length;
  const bodyId = `chapter-${chapter.id}`;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return (
    <div className="sy-card sy-chapter">
      <div className="sy-chapter-head" onClick={onToggle}>
        <button
          type="button"
          className="sy-chapter-title"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          style={{ border: 0, background: "none", padding: 0, color: "inherit", minWidth: 0 }}
        >
          <Chevron aria-hidden="true" />
          <span className="sy-chapter-name">{chapter.name}</span>
        </button>
        <span className="sy-topic-side">
          <button
            type="button"
            className="sy-trash sy-rename"
            aria-label={`Rename ${chapter.name}`}
            aria-haspopup="dialog"
            onClick={(e) => {
              e.stopPropagation();
              onRename("chapter", chapter.id, chapter.name);
            }}
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sy-trash"
            aria-label={`Delete ${chapter.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete("chapter", chapter.id, chapter.name);
            }}
          >
            <Trash2 aria-hidden="true" />
          </button>
          <span className="sy-chapter-count">
            {done}/{chapter.topics.length} done
          </span>
        </span>
      </div>

      {expanded && (
        <div className="sy-chapter-body" id={bodyId}>
          {topics.length === 0 ? (
            <p className="sy-empty-line">{chapter.topics.length === 0 ? `No ${w.topic.many} yet. Add the first one below.` : `No ${w.topic.many} match this filter yet.`}</p>
          ) : (
            topics.map((t) => (
              <div key={t.id} style={{ display: "contents" }}>
                <TopicRow topic={t} onCycle={onCycle} onRename={onRename} onDelete={onDelete} />
                {t.subtopics.map((s) => (
                  <TopicRow key={s.id} topic={s} sub onCycle={onCycle} onRename={onRename} onDelete={onDelete} />
                ))}
              </div>
            ))
          )}
          <AddTopicForm chapter={chapter} />
        </div>
      )}
    </div>
  );
}

const circleLabel = (p: TopicProgress, w: AimWords) =>
  ({
    todo: `${w.todo}. Mark in progress`,
    "in-progress": `In progress. Mark ${w.done.toLowerCase()}`,
    done: `${w.done}. Move back to ${w.todo}`,
  })[p];

function TopicRow({
  topic,
  sub,
  onCycle,
  onRename,
  onDelete,
}: {
  topic: SyllabusTopic;
  sub?: boolean;
  onCycle: (t: SyllabusTopic) => void;
  onRename: (kind: ItemKind, id: string, name: string) => void;
  onDelete: (kind: ItemKind, id: string, name: string) => void;
}) {
  const w = useAimWords();
  const tag = topic.revisionDue ? "Needs review" : topic.planTag;
  return (
    <div className={sub ? "sy-topic sy-subtopic" : "sy-topic"} data-progress={topic.progress}>
      <button
        type="button"
        className="sy-topic-main"
        aria-label={`${topic.name}: ${circleLabel(topic.progress, w)}`}
        onClick={() => onCycle(topic)}
      >
        {topic.progress === "done" ? (
          <span className="sy-circle sy-circle-done">
            <Check aria-hidden="true" strokeWidth={3} />
          </span>
        ) : topic.progress === "in-progress" ? (
          <span className="sy-circle sy-circle-progress" />
        ) : (
          <span className="sy-circle sy-circle-todo" />
        )}
        <span className="sy-topic-name">{topic.name}</span>
      </button>
      <div className="sy-topic-side">
        {topic.progress === "in-progress" ? (
          <span className="sy-badge sy-badge-progress">In progress</span>
        ) : (
          tag && <span className="sy-badge sy-badge-tag">{tag}</span>
        )}
        <button type="button" className="sy-trash sy-rename" aria-label={`Rename ${topic.name}`} aria-haspopup="dialog" onClick={() => onRename("topic", topic.id, topic.name)}>
          <Pencil aria-hidden="true" />
        </button>
        <button type="button" className="sy-trash" aria-label={`Remove ${topic.name}`} onClick={() => onDelete("topic", topic.id, topic.name)}>
          <Trash2 aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const NAME_LIMIT: Record<ItemKind, number> = { subject: 80, chapter: 120, topic: 160 };

function RenameForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const toaster = useToaster();
  const [name, setName] = useState(item.name);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === item.name) return onClose();
    setSaving(true);
    const res = await reach(renameSyllabusItem(item.kind, item.id, name));
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toaster.show({ tone: "success", title: `Renamed to ${name.trim()}.` });
    onClose();
  };
  return (
    <form className="sy-modal-form" onSubmit={submit}>
      <label className="sy-modal-field">
        <span className="sy-new-label">Name</span>
        <input className="sy-field" type="text" required maxLength={NAME_LIMIT[item.kind]} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && (
        <p className="sy-error" role="alert">
          {error}
        </p>
      )}
      <div className="sy-modal-actions sb-sheet-actions">
        <button type="button" className="sy-btn sy-btn-quiet sb-sheet-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="sy-btn sy-btn-primary sy-btn-sm sb-sheet-main" style={{ padding: "0 16px" }} disabled={saving}>
          {saving ? "Saving\u2026" : "Save name"}
        </button>
      </div>
    </form>
  );
}

function AddTopicForm({ chapter }: { chapter: SyllabusChapter }) {
  const toaster = useToaster();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const w = useAimWords();
  const short = chapter.name.split("·")[0].trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const res = await reach(addSyllabusItem("topic", name, chapter.id));
    setSaving(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    setName("");
  };
  return (
    <form className="sy-add-topic" onSubmit={submit}>
      <input
        type="text"
        maxLength={160}
        placeholder={`+ Add ${w.topic.one} to ${short}...`}
        aria-label={`Add ${w.topic.one} to ${chapter.name}`}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" disabled={saving}>
        Add {w.topic.one}
      </button>
    </form>
  );
}
