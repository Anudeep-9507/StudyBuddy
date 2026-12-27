"use client";

import { ChevronLeft, ChevronRight, MoonStar, Sun, Sunrise, Sunset, TrendingUp, type LucideIcon } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useEffectEvent, type CSSProperties, type ReactNode } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { EmptyState, Icon, type IconName } from "@/components/ui";
import { cap } from "@/lib/aim-words";
import { cx } from "@/lib/cx";
import { cardOfAnalysis } from "@/lib/share/card";
import { openShare } from "@/lib/share/store";
import {
  analysisHref,
  bestPart,
  buddyNote,
  chartLines,
  comparison,
  formatMinutes,
  periodAfter,
  periodBefore,
  periodTitle,
  VIEW_LABEL,
  VIEWS,
  type Analysis,
  type Bar,
  type DayPart,
  type NextStep,
  type PartId,
  type Share,
} from "@/lib/study-loop/analysis";
import { useSharedFocus } from "@/lib/study-loop/focus-store";
import { isBreakSlot } from "@/lib/study-loop/timer";
import "./analysis.css";

/** The Analysis page: one total, one chart, and what it says about when, on what and what next. */
export function AnalysisStudio({ data }: { data: Analysis }) {
  const running = useSharedFocus();
  const note = buddyNote(data);
  const empty = data.totalMinutes === 0;
  const best = bestPart(data.parts);
  const title = periodTitle(data.view, data.period, data.today);
  const proud = comparison(data)?.up || (data.view === "day" && data.goalDays > 0);

  // Buddy opens his notes once per visit, not at every change of period.
  const greet = useEffectEvent(() => emitBuddy(empty ? "report-empty" : proud ? "report-good" : "report", { target: null }));
  useEffect(() => {
    const t = setTimeout(greet, 900);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="an">
      <div className="an-head">
        <h1 className="rv-h1 an-h1">Analysis</h1>
        <nav className="an-tabs" aria-label="Show focus by">
          {VIEWS.map((v) => (
            <Link key={v} href={analysisHref(v, data.current ? data.today : data.day, data.today)} scroll={false} className="an-tab" aria-current={v === data.view ? "true" : undefined}>
              {VIEW_LABEL[v]}
              <Pending />
            </Link>
          ))}
        </nav>
        <Stepper data={data} title={title} />
      </div>

      <div className="an-top">
        <section className="st-card an-focus" aria-label={`Focus time, ${title}`}>
          <div className="an-focus-head">
            <div>
              <h2 className="st-card-title">Focus time</h2>
              <p className="an-total">{formatMinutes(data.totalMinutes)}</p>
              {!empty && <Facts data={data} />}
            </div>
            <div className="an-focus-side">
              {!empty && (
                <button type="button" className="st-btn st-btn-h8 st-btn-tint" onClick={() => openShare({ kind: "stats", card: cardOfAnalysis(data) })}>
                  <Icon name="share" size={16} />
                  Share
                </button>
              )}
              <GoalChip data={data} />
            </div>
          </div>
          {empty ? (
            <EmptyState
              icon="chart-column"
              title={data.current ? "Nothing here yet" : "No focus in this time"}
              body={data.current ? "Finish a slot and it shows up here." : undefined}
              action={
                data.current ? (
                  <Link href="/today" className="st-btn st-btn-h9 st-btn-tint">
                    Go to Today
                  </Link>
                ) : (
                  <Link href={analysisHref(data.view, data.today, data.today)} scroll={false} className="st-btn st-btn-h9 st-btn-tint">
                    {data.view === "day" ? "Back to today" : `Back to this ${data.view}`}
                  </Link>
                )
              }
            />
          ) : (
            <Chart data={data} />
          )}
          {data.current && running && !isBreakSlot(running.timer) && <p className="st-meta an-running">The slot that is running joins in once it ends.</p>}
        </section>

        <div className="an-side">
          <section className="st-card an-note" aria-label={"Buddy\u2019s note"}>
            <div>
              <h2 className="st-card-title">{note.title}</h2>
              <p className="an-note-text">{note.text}</p>
            </div>
            <div className="an-perch" aria-hidden="true" />
          </section>
          {data.subjects.length > 0 && <Subjects shares={data.subjects} title={`By ${data.words.subject.one}`} />}
        </div>
      </div>

      <div className="an-bottom">
        {data.view !== "day" && !empty && <TimeOfDay parts={data.parts} best={best?.id ?? null} />}
        {(data.slots.planned > 0 || data.topicsDone > 0 || data.revisionsDone > 0) && <Finished data={data} />}
        {data.next.length > 0 && <Next steps={data.next} />}
      </div>
    </div>
  );
}

/** Lights up the tab that was pressed while its numbers load. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="an-pending" aria-hidden="true" /> : null;
}

function Stepper({ data, title }: { data: Analysis; title: string }) {
  const { view, period, today, first, current } = data;
  const back = first && first < period.from ? periodBefore(view, period) : null;
  const on = current ? null : periodAfter(view, period);
  return (
    <div className="an-step" role="group" aria-label={`Change ${view}`}>
      <StepLink to={back && analysisHref(view, back.to, today)} label={`Previous ${view}`} icon={ChevronLeft} />
      <span className="an-step-title" aria-live="polite">{title}</span>
      <StepLink to={on && analysisHref(view, on.from, today)} label={`Next ${view}`} icon={ChevronRight} />
    </div>
  );
}
function StepLink({ to, label, icon: Glyph }: { to: string | null; label: string; icon: LucideIcon }) {
  const inner = <Glyph size={20} aria-hidden="true" />;
  return to ? (
    <Link href={to} scroll={false} className="an-step-btn" aria-label={label} title={label}>
      {inner}
      <Pending />
    </Link>
  ) : (
    <span className="an-step-btn is-off" aria-hidden="true">{inner}</span>
  );
}

function Facts({ data }: { data: Analysis }) {
  const vs = comparison(data);
  return (
    <p className="an-facts">
      {vs && (
        <span className={cx(vs.up && "is-up")}>
          {vs.up && <TrendingUp size={16} aria-hidden="true" />}
          {vs.text}
        </span>
      )}
      {data.view !== "day" && <span>About {formatMinutes(data.perDayMinutes)} a day</span>}
    </p>
  );
}

function GoalChip({ data }: { data: Analysis }) {
  if (data.view !== "day")
    return data.goalDays ? (
      <span className="st-chip an-goal">
        <Icon name="check" size={14} />
        Goal reached on {data.goalDays} {data.goalDays === 1 ? "day" : "days"}
      </span>
    ) : null;
  if (!data.goalMinutes || !data.totalMinutes) return null;
  const met = data.totalMinutes >= data.goalMinutes;
  return (
    <span className="st-chip an-goal">
      {met && <Icon name="check" size={14} />}
      {met ? "Goal reached" : `${Math.floor((data.totalMinutes / data.goalMinutes) * 100)}% of your ${formatMinutes(data.goalMinutes)} goal`}
    </span>
  );
}

/** Focus per hour, day or month. A day or a month opens when it is pressed. */
function Chart({ data }: { data: Analysis }) {
  const max = Math.max(...data.bars.map((b) => b.minutes), 1);
  const lines = chartLines(max);
  const top = lines[lines.length - 1];
  // Only the tallest bar wears its number; the rest show theirs when pointed at.
  const peak = data.bars.findIndex((b) => b.minutes === max);
  const goals = data.bars.some((b) => b.met !== null);
  return (
    <div className={`an-chart is-${data.view}`}>
      <div className="an-plot">
        <div className="an-lines" aria-hidden="true">
          {[0, ...lines].map((m) => (
            <span key={m} style={{ bottom: `${(m / top) * 100}%` }}>
              <i>{m === 0 ? "0" : formatMinutes(m).replace(" min", "m")}</i>
            </span>
          ))}
        </div>
        <ol className="an-bars">
          {data.bars.map((b, i) => (
            <li key={b.key}>
              <Column bar={b} data={data} share={b.minutes / top} peak={i === peak} edge={i < data.bars.length * 0.15 ? "start" : i >= data.bars.length * 0.85 ? "end" : undefined} />
              <span className="an-label" aria-hidden="true">{b.label}</span>
            </li>
          ))}
        </ol>
      </div>
      {goals && (
        <p className="an-legend">
          <span>
            <i className="is-met" aria-hidden="true" />
            Goal reached
          </span>
          <span>
            <i aria-hidden="true" />
            Below the goal
          </span>
        </p>
      )}
    </div>
  );
}

function Column({ bar: b, data, share, peak, edge }: { bar: Bar; data: Analysis; share: number; peak: boolean; edge?: "start" | "end" }) {
  const value = formatMinutes(b.minutes);
  const words = b.ahead ? `${b.name}, still to come` : `${b.name}, ${b.minutes ? value : "no focus"}${b.met ? ", goal reached" : ""}`;
  const fill = (
    <>
      <span className={cx("an-fill", b.met === false && "is-short", b.minutes === 0 && "is-none")} style={{ "--h": share } as CSSProperties} />
      {peak && <span className="an-peak" aria-hidden="true" style={{ "--h": share } as CSSProperties}>{value}</span>}
      {!b.ahead && (
        <span className="an-tip" aria-hidden="true" style={{ "--h": share } as CSSProperties}>
          <strong>{b.minutes ? value : "No focus"}</strong>
          {b.name}
        </span>
      )}
      <span className="sr-only">{words}</span>
    </>
  );
  const className = cx("an-col", edge && `is-${edge}`);
  if (b.ahead || (!b.day && !b.minutes)) return <span className={className}>{fill}</span>;
  if (b.day)
    return (
      <Link href={analysisHref(data.view === "year" ? "month" : "day", b.day, data.today)} scroll={false} prefetch={false} className={className}>
        {fill}
      </Link>
    );
  // An hour opens nothing. It takes focus so a tap or the keyboard shows its number.
  return (
    <span className={className} tabIndex={0} role="img" aria-label={words}>
      {fill}
    </span>
  );
}

function Subjects({ shares, title }: { shares: Share[]; title: string }) {
  const max = Math.max(...shares.map((s) => s.minutes));
  return (
    <section className="st-card" aria-label={title}>
      <h2 className="st-card-title">{title}</h2>
      <ul className="an-shares">
        {shares.map((s) => (
          <li key={s.name}>
            <span className="an-share-name">{s.name}</span>
            <span className="an-share-time">{formatMinutes(s.minutes)}</span>
            <span className="an-share-bar" aria-hidden="true">
              <i style={{ width: `${(s.minutes / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PART_ICON: Record<PartId, LucideIcon> = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: MoonStar };

/** Four moments of the day; the bigger the circle, the more focus. */
function TimeOfDay({ parts, best }: { parts: DayPart[]; best: PartId | null }) {
  const max = Math.max(...parts.map((p) => p.minutes), 1);
  return (
    <section className="st-card an-when" aria-label="When you focus">
      <h2 className="st-card-title">When you focus</h2>
      <ul className="an-parts">
        {parts.map((p) => {
          const Glyph = PART_ICON[p.id];
          return (
            <li key={p.id} className={cx(p.id === best && "is-best", !p.minutes && "is-none")} title={p.hours}>
              <span className="an-part-disc" aria-hidden="true">
                <i style={{ "--r": Math.sqrt(p.minutes / max) } as CSSProperties}>
                  <Glyph size={18} />
                </i>
              </span>
              <span className="an-part-name">{p.name}</span>
              <span className="an-part-time">{p.minutes ? formatMinutes(p.minutes) : "None"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What got done: the plan that was kept, and the topics and revisions finished. */
function Finished({ data }: { data: Analysis }) {
  const { slots, topicsDone, revisionsDone, words: w } = data;
  return (
    <section className="st-card" aria-label="What you got done">
      <h2 className="st-card-title">What you got done</h2>
      <div className="an-plan">
        <p>
          <span>Planned slots</span>
          <strong>{slots.planned ? `${slots.done} of ${slots.planned} done` : "None planned"}</strong>
        </p>
        <span className="an-share-bar" aria-hidden="true">
          <i className="is-done" style={{ width: `${slots.planned ? (slots.done / slots.planned) * 100 : 0}%` }} />
        </span>
      </div>
      <dl className="an-counts">
        <div>
          <dt>{`${cap(topicsDone === 1 ? w.topic.one : w.topic.many)} finished`}</dt>
          <dd>{topicsDone}</dd>
        </div>
        <div>
          <dt>{`${cap(revisionsDone === 1 ? w.review.one : w.review.many)} done`}</dt>
          <dd>{revisionsDone}</dd>
        </div>
      </dl>
    </section>
  );
}

const STEP_ICON: Record<NextStep["kind"], IconName> = { revision: "later", subject: "book", exam: "flag" };

function Next({ steps }: { steps: NextStep[] }) {
  return (
    <section className="st-card" aria-label="What to do next">
      <h2 className="st-card-title">What to do next</h2>
      <ul className="an-next">
        {steps.map((s) => (
          <li key={s.kind}>
            <span className="an-next-icon">
              <Icon name={STEP_ICON[s.kind]} size={18} />
            </span>
            <Words title={s.title}>{s.detail}</Words>
            <Link href={s.href} className="st-btn st-btn-h8 st-btn-tint" aria-label={`${s.action}: ${s.title}`}>
              {s.action}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
function Words({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span className="an-next-words">
      <strong>{title}</strong>
      <span>{children}</span>
    </span>
  );
}
