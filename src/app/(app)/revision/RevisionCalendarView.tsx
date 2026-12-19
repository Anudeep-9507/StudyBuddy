"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ScreenSpread } from "@/components/shell/Screen";
import { useToaster } from "@/components/study-loop/Toaster";
import { EmptyState, RevisionItem } from "@/components/ui";
import type { RevisionCalendar, RevisionSlip } from "@/lib/study-loop/revisions";
import { startSession } from "@/lib/study-loop/server/actions";
import { customPlan } from "@/lib/study-loop/timer";

const REVISION_MINUTES = 25;

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="sb-screen-section">
      <h2 className="sb-eyebrow">{label}</h2>
      <ul className="sb-list">{children}</ul>
    </section>
  );
}

/** The revision calendar. Revise starts the timer for that round and opens Today. */
export function RevisionCalendarView({ calendar }: { calendar: RevisionCalendar }) {
  const router = useRouter();
  const toaster = useToaster();
  const [starting, setStarting] = useState(false);

  const revise = async (r: RevisionSlip) => {
    if (starting) return;
    setStarting(true);
    const res = await startSession({
      technique: "custom",
      segments: customPlan(REVISION_MINUTES),
      subjectId: r.subjectId,
      topicId: r.topicId,
      revisionId: r.id,
    });
    setStarting(false);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    router.push("/today");
  };

  const { overdue, due, upcoming, done, performance } = calendar;
  if (!overdue.length && !due.length && !upcoming.length && !done.length) {
    return (
      <EmptyState
        icon="later"
        title="Nothing to revise yet"
        body="When you mark a topic done in Syllabus, its revisions are planned here automatically."
      />
    );
  }

  const main = (
    <>
      {performance && <p className="sb-week">{performance}</p>}
      {overdue.length > 0 && (
        <Section label={`Overdue \u00b7 ${overdue.length}`}>
          {overdue.map((r) => (
            <RevisionItem key={r.id} {...r} onStart={() => void revise(r)} />
          ))}
        </Section>
      )}
      <Section label={`Due today \u00b7 ${due.length}`}>
        {due.length ? (
          due.map((r) => <RevisionItem key={r.id} {...r} onStart={() => void revise(r)} />)
        ) : (
          <li className="sb-hint sl-empty-line">
            {upcoming[0] ? `Nothing due today. Next up: ${upcoming[0].topic}, ${upcoming[0].when.charAt(0).toLowerCase()}${upcoming[0].when.slice(1)}.` : "Nothing due today."}
          </li>
        )}
      </Section>
    </>
  );

  const aside = (
    <>
      <Section label={upcoming.length ? `Coming up \u00b7 ${upcoming.length}` : "Coming up"}>
        {upcoming.length ? (
          upcoming.map((r) => <RevisionItem key={r.id} {...r} />)
        ) : (
          <li className="sb-hint sl-empty-line">Nothing scheduled yet. Mark topics done in Syllabus to plan their rounds.</li>
        )}
      </Section>
      {done.length > 0 && (
        <Section label="Revised in the last 2 weeks">
          {done.map((r) => (
            <RevisionItem key={r.id} {...r} />
          ))}
        </Section>
      )}
    </>
  );

  return <ScreenSpread main={main} aside={aside} asideLabel="Upcoming and recent revisions" />;
}
