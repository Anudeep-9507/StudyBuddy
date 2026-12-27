import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, Icon, Skeleton, type IconName } from "@/components/ui";
import { dateOf, KIND_LABEL, kindOf } from "@/lib/admin/format";
import { adminRead } from "@/lib/admin/server";
import type { AdminFeedback, Paged } from "@/lib/admin/types";
import { aimWords } from "@/lib/aim-words";
import { placeNames, type FeedbackKind } from "@/lib/feedback/feedback";
import { Pager, pageOf } from "../Pager";
import { FeedbackActions } from "./FeedbackActions";

export const metadata: Metadata = { title: "Feedback" };
export const unstable_dynamicStaleTime = 0;

const KIND_ICON: Record<FeedbackKind, IconName> = { problem: "bug", idea: "idea", praise: "heart", other: "message-circle" };

export default function FeedbackPage({ searchParams }: PageProps<"/admin/feedback">) {
  return (
    <>
      <h1 className="ad-h1">Feedback</h1>
      <Suspense fallback={<Skeleton lines={6} label="Loading feedback" />}>
        <Feedback searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Feedback({ searchParams }: Pick<PageProps<"/admin/feedback">, "searchParams">) {
  const params = await searchParams;
  const done = params.show === "done";
  const page = pageOf(params.page);
  const list = await adminRead<Paged<AdminFeedback>>("admin_feedback", { p_done: done, p_page: page });
  const places = new Map<string, string>(placeNames(aimWords(null)).map((p) => [p.value, p.label]));
  return (
    <>
      <nav className="ad-filters" aria-label="Show">
        <Link href="/admin/feedback" className="ad-filter" aria-current={done ? undefined : "true"}>
          To read
        </Link>
        <Link href="/admin/feedback?show=done" className="ad-filter" aria-current={done ? "true" : undefined}>
          Done
        </Link>
      </nav>
      {list.rows.length === 0 ? (
        <div className="st-card">
          <EmptyState
            icon="message-circle"
            title={done ? "Nothing marked done yet" : "All read"}
            body={done ? undefined : "What students send from the Feedback tab shows up here."}
          />
        </div>
      ) : (
        <ul className="st-card ad-list">
          {list.rows.map((f) => {
            const kind = kindOf(f.kind);
            const where = places.get(f.place) ?? f.place;
            return (
              <li key={f.id} className="is-tall">
                <span className="ad-list-icon">
                  <Icon name={KIND_ICON[kind]} size={18} />
                </span>
                <div className="ad-list-words">
                  <strong>
                    {KIND_LABEL[kind]}, {where}
                  </strong>
                  <p className={f.comment ? "ad-comment" : undefined}>{f.comment ?? "No comment"}</p>
                  <span>
                    {dateOf(f.sentOn, "UTC")}
                    {" \u00b7 "}
                    {f.from ? (
                      <Link className="sb-link" href={`/admin/students/${f.from.id}`}>
                        {f.from.name}
                      </Link>
                    ) : (
                      "Anonymous"
                    )}
                  </span>
                </div>
                <FeedbackActions id={f.id} done={done} replyTo={f.from?.email ?? null} />
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} total={list.total} href={(p) => `/admin/feedback?${done ? "show=done&" : ""}page=${p}`} />
    </>
  );
}
