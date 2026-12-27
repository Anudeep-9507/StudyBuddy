import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar, EmptyState, Icon, Skeleton } from "@/components/ui";
import { ago, dateOf } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import type { AdminStudent } from "@/lib/admin/types";
import { getViewer } from "@/lib/auth/viewer";
import { formatMinutes } from "@/lib/format";
import { DayChart } from "../../DayChart";
import { StudentChips } from "../StudentChips";
import { StudentActions } from "./StudentActions";

export const metadata: Metadata = { title: "Student" };
export const unstable_dynamicStaleTime = 0;

export default function StudentPage({ params }: PageProps<"/admin/students/[id]">) {
  return (
    <>
      <Link className="ad-back" href="/admin/students">
        <Icon name="chevron" size={18} className="sb-flip" />
        All students
      </Link>
      <Suspense fallback={<Skeleton avatar lines={6} label="Loading the student" />}>
        <Student params={params} />
      </Suspense>
    </>
  );
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function Student({ params }: Pick<PageProps<"/admin/students/[id]">, "params">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [s, viewer] = await Promise.all([adminRead<AdminStudent | null>("admin_student", { p_id: id }), getViewer()]);
  // Not "not found": this shows for a moment after the account is deleted here, too.
  if (!s)
    return (
      <div className="st-card">
        <EmptyState icon="user" title="This account no longer exists" />
      </div>
    );
  const now = new Date();
  const facts: [string, string][] = [
    ["Joined", dateOf(s.joined, viewer.timezone)],
    ["Last active", ago(s.lastActive, now, viewer.timezone)],
    ["Focus this week", s.weekMinutes ? formatMinutes(s.weekMinutes) : "None"],
    ["Focus in total", s.totalMinutes ? `${formatMinutes(s.totalMinutes)} on ${s.daysStudied} ${s.daysStudied === 1 ? "day" : "days"}` : "None"],
    ["Daily goal", s.goalMinutes ? formatMinutes(s.goalMinutes) : "None"],
    ["Best streak", `${s.bestStreak} ${s.bestStreak === 1 ? "day" : "days"}`],
    ["Subjects", String(s.subjects)],
    ["Study mates", String(s.mates)],
    ["Study room now", s.room ? (s.room.name ?? "A private room") : "None"],
    ...(s.roomName ? [["Name in rooms", s.roomName] as [string, string]] : []),
    ...(s.blockedBy ? [["Blocked by", `${s.blockedBy} ${s.blockedBy === 1 ? "person" : "people"}`] as [string, string]] : []),
  ];
  return (
    <>
      <section className="st-card ad-profile" aria-label="Account">
        <Avatar name={s.name} src={s.avatarUrl ?? undefined} size="lg" />
        <div className="ad-profile-words">
          <h1 className="ad-h1">{s.name}</h1>
          <p>
            <span>@{s.username}</span>
            <a className="sb-link" href={`mailto:${s.email}`}>
              {s.email}
            </a>
          </p>
          <div className="ad-chips">
            <StudentChips student={s} />
          </div>
        </div>
        <StudentActions student={{ id: s.id, name: s.name, username: s.username, roomName: s.roomName, email: s.email, confirmed: s.confirmed, suspended: s.suspended, admin: s.admin }} />
      </section>

      <div className="ad-two">
        <section className="st-card" aria-label="At a glance">
          <h2 className="st-card-title">At a glance</h2>
          <dl className="ad-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <DayChart title="Focus time, by day" days={s.days.map((d) => ({ day: d.day, value: d.minutes }))} say={formatMinutes} />
      </div>
    </>
  );
}
