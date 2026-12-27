"use client";

import type { InputHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/ui";
import { GOAL_MINUTES, HABIT_DAYS, hoursText, suggestedGoal, type AimKind } from "@/lib/onboarding/plan";
import { addDays, daysBetween } from "@/lib/study-loop/dates";
import { AIM_WORDS, examDay } from "@/lib/study-loop/exam";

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

const AIM_ICON: Record<AimKind, IconName> = { exam: "trophy", school: "book", skill: "sparkle", work: "chart-column", habit: "repeat", other: "globe" };
const AIMS: Choice<AimKind>[] = (Object.keys(AIM_ICON) as AimKind[]).map((k) => ({ value: k, title: AIM_WORDS[k].choice, icon: AIM_ICON[k] }));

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

/** The question for each aim. The box's label and example are the ones Settings uses later, so both read the same. */
const TARGETS: Record<AimKind, { title: string; lead: string; when: string }> = {
  exam: { title: "Which exam is it?", lead: "Add the date if you know it. Buddy counts down the days and shows how far you\u2019ve come as you work.", when: "When is it? (optional)" },
  school: { title: "What would make this year a win?", lead: "A few words are enough. Today keeps it in sight.", when: "By when? (optional)" },
  skill: { title: "What do you want to be able to do?", lead: "A few words are enough. Today keeps it in sight.", when: "By when? (optional)" },
  work: { title: "What do you want to finish?", lead: "Add a due date and Today counts down to it.", when: "Due date (optional)" },
  habit: { title: "Which habit do you want to keep?", lead: "Pick how long to keep it up. Today counts the days.", when: "For how long?" },
  other: { title: "What does winning look like?", lead: "A few words are enough. Today keeps it in sight.", when: "By when? (optional)" },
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
  const words = AIM_WORDS[aim];
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        {t.title}
      </h1>
      <p className="ob-lead">{t.lead}</p>
      <div className="ob-fields">
        <label className="sb-field">
          <span className="sb-label">{words.name}</span>
          <input
            className="sb-input ob-input"
            data-first
            value={target}
            maxLength={max}
            placeholder={words.placeholder}
            autoComplete="off"
            onChange={(e) => onTarget(e.target.value)}
            {...targetDone}
          />
        </label>
        {aim === "habit" ? (
          <HabitLength today={today} by={by} label={t.when} onBy={onBy} />
        ) : (
          <label className="sb-field">
            <span className="sb-label">{t.when}</span>
            <input className="sb-input ob-input" type="date" min={today} value={by} onChange={(e) => onBy(e.target.value)} />
          </label>
        )}
      </div>
    </>
  );
}

/** A habit is kept for a stretch of days, not until a date, so it picks a length; "No end" leaves the date empty. */
function HabitLength({ today, by, label, onBy }: { today: string; by: string; label: string; onBy: (v: string) => void }) {
  const left = by ? daysBetween(today, by) : 0;
  return (
    <div className="sb-field">
      <span className="sb-label">{label}</span>
      <Choices
        name="habit-days"
        label={label}
        options={[
          ...HABIT_DAYS.map((d) => ({ value: d, title: `${d} days`, detail: `Until ${examDay(addDays(today, d), today)}` })),
          { value: 0, title: "No end", detail: "Just keep going" },
        ]}
        value={left}
        onPick={(d) => onBy(d ? addDays(today, d) : "")}
      />
    </div>
  );
}

const IDEAS: Record<AimKind, string[]> = {
  exam: ["Maths", "Science", "History", "Current affairs"],
  school: ["Maths", "Science", "English", "History"],
  skill: ["Basics", "Practice drills", "A small project", "Theory"],
  work: ["Research", "Planning", "Building", "Writing"],
  habit: ["Reading", "Writing", "Exercise", "A language"],
  other: ["Reading", "Writing", "Research", "Practice"],
};

/** The "first up" question in each aim's own words. Whatever they add becomes a subject in Syllabus. */
const FIRST_UP: Record<AimKind, { title: string; lead: string; label: string; placeholder: string }> = {
  exam: { title: "What will you start with?", lead: "Add a subject or two. They\u2019ll be waiting in your Syllabus.", label: "Subject", placeholder: "Type a subject" },
  school: { title: "Which subjects are you taking?", lead: "Add a subject or two. They\u2019ll be waiting in your Syllabus.", label: "Subject", placeholder: "Type a subject" },
  skill: { title: "What will you practise first?", lead: "Add an area of the skill or two. They\u2019ll be waiting in your Learning plan.", label: "Area", placeholder: "Type an area" },
  work: { title: "What are the first parts of it?", lead: "Add a part or two. They\u2019ll be waiting in your Project plan.", label: "Part", placeholder: "Type a part" },
  habit: { title: "What will you do each day?", lead: "Add what the habit is made of. You can track each one in your Habit plan.", label: "Activity", placeholder: "Type an activity" },
  other: { title: "Where will you start?", lead: "Add an area or two. They\u2019ll be waiting in your Plan.", label: "Area", placeholder: "Type an area" },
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
  const w = FIRST_UP[aim];
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        {w.title}
      </h1>
      <p className="ob-lead">{w.lead}</p>
      <div className="ob-add">
        <input
          className="sb-input ob-input"
          data-first
          aria-label={w.label}
          value={draft}
          maxLength={max}
          disabled={full}
          placeholder={full ? "That\u2019s plenty to begin with" : w.placeholder}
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
        <ul className="ob-tags" aria-label={`Your ${w.label.toLowerCase()}s`}>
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

const STUDY_AIMS: readonly AimKind[] = ["exam", "school"];

export function NowStep({ aim, value, onPick }: { aim: AimKind; value: number | undefined; onPick: (v: number) => void }) {
  return (
    <>
      <h1 className="ob-title" tabIndex={-1}>
        {STUDY_AIMS.includes(aim) ? "How much do you study now?" : aim === "habit" ? "How much time does it get now?" : "How much time do you give it now?"}
      </h1>
      <p className="ob-lead">On a normal day. It helps Buddy suggest a goal you can keep.</p>
      <Choices name="now" label="How much you do now" options={NOWS} value={value} onPick={onPick} />
    </>
  );
}

/** The top goal is a floor, not a ceiling, and sounds like what it takes. */
const GOAL_DETAIL: Record<number, string> = { 360: "6 hours or more a day. Top 1% effort" };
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
      <p className="ob-lead">You can change it later in Settings.</p>
      <Choices
        name="goal"
        label="Your daily goal"
        options={GOAL_MINUTES.map((m) => ({
          value: m,
          title: GOAL_NAME[m],
          detail: GOAL_DETAIL[m] ?? `${hoursText(m)} a day`,
          badge: m === pick ? "Buddy\u2019s pick" : undefined,
        }))}
        value={value}
        onPick={onPick}
      />
      {/* The week side by side only when the goal is more than they do now; a smaller goal is no race to show. */}
      {value !== undefined && value > now && (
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
