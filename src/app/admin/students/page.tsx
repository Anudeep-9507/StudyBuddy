import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar, EmptyState, Icon, Skeleton } from "@/components/ui";
import { ago } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import { STUDENT_FILTERS, type AdminStudentRow, type Paged, type StudentFilter } from "@/lib/admin/types";
import { getViewer } from "@/lib/auth/viewer";
import { formatMinutes } from "@/lib/format";
import { Pager, pageOf } from "../Pager";
import { StudentChips } from "./StudentChips";

export const metadata: Metadata = { title: "Students" };
export const unstable_dynamicStaleTime = 0;

const FILTER_LABEL: Record<StudentFilter, string> = {
  all: "All",
  studied: "Studied this week",
  quiet: "Away 2 weeks or more",
  unconfirmed: "Email not confirmed",
  suspended: "Suspended",
};

export default function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  return (
    <>
      <h1 className="ad-h1">Students</h1>
      <Suspense fallback={<Skeleton lines={8} label="Loading students" />}>
        <Students searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Students({ searchParams }: Pick<PageProps<"/admin/students">, "searchParams">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const show = STUDENT_FILTERS.find((f) => f === params.show) ?? "all";
  const page = pageOf(params.page);
  const [list, viewer] = await Promise.all([
    adminRead<Paged<AdminStudentRow>>("admin_students", { p_search: q, p_show: show, p_page: page }),
    getViewer(),
  ]);
  const now = new Date();
  const href = (to: { show?: StudentFilter; page?: number }) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    const filter = to.show ?? show;
    if (filter !== "all") next.set("show", filter);
    if (to.page && to.page > 1) next.set("page", String(to.page));
    return `/admin/students${next.size ? `?${next}` : ""}`;
  };

  return (
    <>
      <div className="ad-tools">
        {/* The key empties the field when "Clear" takes the search out of the address. */}
        <Form key={q} action="/admin/students" className="ad-search" role="search">
          <Icon name="search" size={18} />
          <input className="sb-input" type="search" name="q" defaultValue={q} placeholder="Name, username or email" aria-label="Search students" autoComplete="off" />
          {show !== "all" && <input type="hidden" name="show" value={show} />}
        </Form>
        <nav className="ad-filters" aria-label="Show">
          {STUDENT_FILTERS.map((f) => (
            <Link key={f} href={href({ show: f })} className="ad-filter" aria-current={f === show ? "true" : undefined}>
              {FILTER_LABEL[f]}
            </Link>
          ))}
        </nav>
      </div>

      {list.rows.length === 0 ? (
        <div className="st-card">
          <EmptyState
            icon="users"
            title={q ? `Nobody matches \u201c${q}\u201d` : "Nobody here"}
            body={q ? "Check the spelling, or try part of their email." : "No students fit this filter right now."}
            action={
              <Link className="st-btn st-btn-tint st-btn-h9" href="/admin/students">
                Show all students
              </Link>
            }
          />
        </div>
      ) : (
        <div className="st-card ad-table-card">
          <table className="ad-table">
            <caption className="sr-only">
              {list.total} {list.total === 1 ? "student" : "students"}
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  {list.total} {list.total === 1 ? "student" : "students"}
                </th>
                <th scope="col">Last active</th>
                <th scope="col">Focus this week</th>
                <th scope="col">Joined</th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="ad-person">
                      <Avatar name={s.name} src={s.avatarUrl ?? undefined} />
                      <div className="ad-person-words">
                        <span className="ad-person-name">
                          {/* Its hit area is the whole row (admin.css). */}
                          <Link className="ad-row-link" href={`/admin/students/${s.id}`} prefetch={false}>
                            {s.name}
                          </Link>
                          <StudentChips student={s} />
                        </span>
                        <span className="ad-person-mail">{s.email}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Last active">{ago(s.lastActive, now, viewer.timezone)}</td>
                  <td data-label="Focus this week">{s.weekMinutes ? formatMinutes(s.weekMinutes) : "None"}</td>
                  <td data-label="Joined">{ago(s.joined, now, viewer.timezone)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} total={list.total} href={(p) => href({ page: p })} />
    </>
  );
}
