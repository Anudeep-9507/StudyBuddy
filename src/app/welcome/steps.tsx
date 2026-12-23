"use client";

import type { InputHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/ui";
import { GOAL_MINUTES, hoursText, suggestedGoal, type AimKind } from "@/lib/onboarding/plan";

interface Choice<T> {
  value: T;
  title: string;
  detail?: string;
  icon?: IconName;
  badge?: string;
}

/** Big tappable answers. Real radio buttons underneath, so the arrow keys and screen readers work. */
function Choices<T extends string | number>({ name, label, options, value, onPick }: {
  name: string;
  label: string;
  options: Choice<T>[];
  value: T | undefined;
  onPick: (v: T) => void;
}) {
  return (
    <div className="ob-choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className="ob-choice">
          <input type="radio" name={name} checked={value === o.value} onChange={() => onPick(o.value)} />
          {o.icon && (
            <span className="ob-choice-icon">
              <Icon name={o.icon} size={20} />
            </span>
          )}
          <span className="ob-choice-text">
            <span className="ob-choice-title">{o.title}</span>
            {o.detail && <span className="ob-choice-detail">{o.detail}</span>}
          </span>
          {o.badge && <span className="st-chip">{o.badge}</span>}
          <span className="ob-choice-check">
            <Icon name="check" size={14} />
          </span>
        </label>
      ))}
    </div>
  );
}

const AIMS: Choice<AimKind>[] = [
  { value: "exam", title: "An exam or test", icon: "trophy" },
  { value: "school", title: "School or college", icon: "book" },
  { value: "skill", title: "Learning a new skill", icon: "sparkle" },
  { value: "work", title: "Work or a project", icon: "chart-column" },
  { value: "habit", title: "A daily habit", icon: "repeat" },
  { value: "other", title: "Something else", icon: "globe" },
];

export function AimStep({ value, onPick }: { value: AimKind | undefined; onPick: (v: AimKind) => void }) {
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        What are you working towards?
      </h1>
      <p className="ob-lead">Pick the closest one.</p>
      <Choices name="aim" label="What you are working towards" options={AIMS} value={value} onPick={onPick} />
    </>
  );
}

const TARGETS: Record<AimKind, { title: string; label: string; placeholder: string; when: string }> = {
  exam: { title: "Which exam is it?", label: "Exam", placeholder: "UPSC CSE, GATE, finals", when: "When is it? (optional)" },
  school: { title: "What would make this year a win?", label: "Your win", placeholder: "Top grades in science", when: "By when? (optional)" },
  skill: { title: "What do you want to be able to do?", label: "Your goal", placeholder: "Hold a chat in Spanish", when: "By when? (optional)" },
  work: { title: "What do you want to finish?", label: "Your project", placeholder: "Launch my portfolio", when: "By when? (optional)" },
  habit: { title: "Which habit do you want to keep?", label: "Your habit", placeholder: "Read every evening", when: "By when? (optional)" },
  other: { title: "What does winning look like?", label: "Your goal", placeholder: "Finish what I started", when: "By when? (optional)" },
};

export function TargetStep({ aim, target, by, today, max, onTarget, targetDone, onBy }: {
  aim: AimKind;
  target: string;
  by: string;
  today: string;
  max: number;
  onTarget: (v: string) => void;
  /** Focus and blur handlers for the box, so Buddy can answer once it is filled in. */
  targetDone: Pick<InputHTMLAttributes<HTMLInputElement>, "onFocus" | "onBlur">;
  onBy: (v: string) => void;
}) {
  const t = TARGETS[aim];
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        {t.title}
      </h1>
      <p className="ob-lead">{aim === "exam" ? "With a date, Today counts down the days for you." : "A few words are enough."}</p>
      <div className="ob-fields">
        <label className="sb-field">
          <span className="sb-label">{t.label}</span>
          <input
            className="sb-input ob-input"
            data-first
            value={target}
            maxLength={max}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(e) => onTarget(e.target.value)}
            {...targetDone}
          />
        </label>
        <label className="sb-field">
          <span className="sb-label">{t.when}</span>
          <input className="sb-input ob-input" type="date" min={today} value={by} onChange={(e) => onBy(e.target.value)} />
        </label>
      </div>
    </>
  );
}

const IDEAS: Record<AimKind, string[]> = {
  exam: ["Maths", "Science", "History", "Current affairs"],
  school: ["Maths", "Science", "English", "History"],
  skill: ["Coding", "A language", "Design", "Music"],
  work: ["Research", "Writing", "Planning", "Practice"],
  habit: ["Reading", "Writing", "A language", "Practice"],
  other: ["Reading", "Writing", "Research", "Practice"],
};

export function SubjectsStep({ aim, subjects, draft, full, max, onDraft, onAdd, onRemove }: {
  aim: AimKind;
  subjects: string[];
  draft: string;
  full: boolean;
  max: number;
  onDraft: (v: string) => void;
  onAdd: (s: string) => void;
  onRemove: (s: string) => void;
}) {
  const add = () => {
    if (!draft.trim()) return;
    onAdd(draft);
    onDraft("");
  };
  const ideas = IDEAS[aim].filter((i) => !subjects.some((s) => s.toLowerCase() === i.toLowerCase()));
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        What will you start with?
      </h1>
      <p className="ob-lead">Add a subject or two. They&rsquo;ll be waiting in your Syllabus.</p>
      <div className="ob-add">
        <input
          className="sb-input ob-input"
          data-first
          aria-label="Subject"
          value={draft}
          maxLength={max}
          disabled={full}
          placeholder={full ? "That\u2019s plenty to begin with" : "Type a subject"}
          autoComplete="off"
          onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds what is typed; on an empty box it moves on.
            if (e.key !== "Enter" || !draft.trim() || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }}
        />
        <button type="button" className="sb-btn sb-btn-soft ob-add-btn" disabled={full || !draft.trim()} onClick={add}>
          <Icon name="plus" size={18} />
          Add
        </button>
      </div>
      {subjects.length > 0 && (
        <ul className="ob-tags" aria-label="Your subjects">
          {subjects.map((s) => (
            <li key={s} className="ob-tag is-mine">
              <span>{s}</span>
              <button type="button" aria-label={`Remove ${s}`} onClick={() => onRemove(s)}>
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && ideas.length > 0 && (
        <div className="ob-tags" role="group" aria-label="Ideas">
          {ideas.map((s) => (
            <button key={s} type="button" className="ob-tag" onClick={() => onAdd(s)}>
              <Icon name="plus" size={14} />
              {s}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

const NOWS: Choice<number>[] = [
  { value: 0, title: "I\u2019m just starting" },
  { value: 30, title: "Under an hour" },
  { value: 90, title: "1 to 2 hours" },
  { value: 210, title: "3 to 4 hours" },
  { value: 300, title: "5 hours or more" },
];

export function NowStep({ value, onPick }: { value: number | undefined; onPick: (v: number) => void }) {
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        How much do you do now?
      </h1>
      <p className="ob-lead">On a normal day. It helps Buddy suggest a goal you can keep.</p>
      <Choices name="now" label="How much you do now" options={NOWS} value={value} onPick={onPick} />
    </>
  );
}

const GOAL_NAME: Record<number, string> = { 30: "Easy start", 60: "Steady", 120: "Focused", 240: "Serious", 360: "All in" };
const perWeek = (minutes: number) => `${Math.round((minutes * 7) / 6) / 10} h a week`;

export function GoalStep({ now, value, onPick }: { now: number; value: number | undefined; onPick: (v: number) => void }) {
  const pick = suggestedGoal(now);
  const most = Math.max(now, value ?? 0, 1);
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        Pick your daily goal
      </h1>
      <p className="ob-lead">You can set a different one on any day.</p>
      <Choices
        name="goal"
        label="Your daily goal"
        options={GOAL_MINUTES.map((m) => ({
          value: m,
          title: GOAL_NAME[m],
          detail: `${hoursText(m)} a day`,
          badge: m === pick ? "Buddy\u2019s pick" : undefined,
        }))}
        value={value}
        onPick={onPick}
      />
      {value !== undefined && (
        <dl className="ob-compare">
          {[
            { label: "Now", minutes: now, goal: false },
            { label: "Your goal", minutes: value, goal: true },
          ].map((r) => (
            <div key={r.label} className={r.goal ? "is-goal" : undefined}>
              <dt>{r.label}</dt>
              <dd>
                <span className="ob-bar" aria-hidden="true">
                  <span style={{ width: `${(r.minutes / most) * 100}%` }} />
                </span>
                <span className="ob-bar-value">{perWeek(r.minutes)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
