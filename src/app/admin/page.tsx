import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon, Skeleton, type IconName } from "@/components/ui";
import { ago, logLine, versus } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import type { AdminOverview } from "@/lib/admin/types";
import { getViewer } from "@/lib/auth/viewer";
import { formatMinutes } from "@/lib/format";
import { DayChart } from "./DayChart";

export const metadata: Metadata = { title: { absolute: "StudyBuddy admin" } };
/** Always read again: these are the numbers of now. */
export const unstable_dynamicStaleTime = 0;

export default function OverviewPage() {
  return (
    <>
      <h1 className="ad-h1">Overview</h1>
      <Suspense fallback={<Skeleton lines={6} label="Loading the overview" />}>
        <Overview />
      </Suspense>
    </>
  );
}

const students = (n: number) => `${n} ${n === 1 ? "student" : "students"}`;

async function Overview() {
  const [o, viewer] = await Promise.all([adminRead<AdminOverview>("admin_overview"), getViewer()]);
  const now = new Date();
  const steps: [string, number][] = [
    ["Signed up", o.students],
    ["Confirmed their email", o.steps.confirmed],
    ["Finished the welcome", o.steps.welcomed],
    ["Added a subject", o.steps.planned],
    ["Finished a focus session", o.steps.focused],
    ["Studied on 3 days or more", o.steps.returned],
  ];
  return (
    <>
      {(o.newFeedback > 0 || o.unconfirmed > 0) && (
        <section className="ad-todo" aria-label="Needs you">
          {o.newFeedback > 0 && <Todo href="/admin/feedback" icon="message-circle" text={`${o.newFeedback} new feedback to read`} />}
          {o.unconfirmed > 0 && (
            <Todo href="/admin/students?show=unconfirmed" icon="alert" text={`${students(o.unconfirmed)} can\u2019t log in until ${o.unconfirmed === 1 ? "the" : "their"} email is confirmed`} />
          )}
        </section>
      )}

      <dl className="ad-stats">
        <Stat label="Students" value={String(o.students)} note={o.joined ? `${o.joined} joined this week` : "Nobody new this week"} />
        <Stat label="Studied this week" value={String(o.studied)} note={versus(o.studied, o.studiedBefore, String)} />
        <Stat label="Focus time this week" value={formatMinutes(o.minutes)} note={versus(o.minutes, o.minutesBefore, formatMinutes)} />
        <Stat label="Focusing right now" value={String(o.focusing)} note={`${o.inRooms} in study rooms`} live={o.focusing > 0} />
      </dl>

      <div className="ad-two">
        <DayChart title="Students who studied, by day" days={o.days.map((d) => ({ day: d.day, value: d.students }))} say={students} />
        <DayChart title="Focus time, by day" days={o.days.map((d) => ({ day: d.day, value: d.minutes }))} say={formatMinutes} />
      </div>

      <div className="ad-three">
        <section className="st-card" aria-label="How far students get">
          <h2 className="st-card-title">How far students get</h2>
          <ul className="ad-steps">
            {steps.map(([label, n]) => (
              <li key={label}>
                <span>{label}</span>
                <strong>{n}</strong>
                <span className="ad-step-bar" aria-hidden="true">
                  <i style={{ width: `${o.students ? (n / o.students) * 100 : 0}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="st-card" aria-label="Newest students">
          <h2 className="st-card-title">Newest students</h2>
          <ul className="ad-lines">
            {o.newest.map((s) => (
              <li key={s.id}>
                <Link className="ad-line-link" href={`/admin/students/${s.id}`}>
                  {s.name}
                </Link>
                <span className="st-meta">{ago(s.joined, now, viewer.timezone)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="st-card" aria-label="Latest admin actions">
          <h2 className="st-card-title">Latest admin actions</h2>
          {o.log.length === 0 ? (
            <p className="ad-none">Nothing yet. What admins change is listed here.</p>
          ) : (
            <ul className="ad-lines">
              {o.log.map((e) => (
                <li key={e.id}>
                  <span title={e.admin ? `By ${e.admin}` : undefined}>{logLine(e)}</span>
                  <span className="st-meta">{ago(e.at, now, viewer.timezone)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="st-meta">This week is the last 7 days, today included.</p>
    </>
  );
}

function Todo({ href, icon, text }: { href: string; icon: IconName; text: string }) {
  return (
    <Link href={href} className="ad-todo-item">
      <Icon name={icon} size={20} />
      <span>{text}</span>
      <Icon name="chevron" size={18} />
    </Link>
  );
}

function Stat({ label, value, note, live }: { label: string; value: string; note: string; live?: boolean }) {
  return (
    <div className="st-card ad-stat">
      <dt>
        {live && <i className="ad-live st-live-pulse" aria-hidden="true" />}
        {label}
      </dt>
      <dd>{value}</dd>
      <dd className="ad-stat-note">{note}</dd>
    </div>
  );
}
