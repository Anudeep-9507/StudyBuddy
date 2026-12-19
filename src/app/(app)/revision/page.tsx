import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadRevisionCalendar } from "@/lib/study-loop/server/revision-calendar";
import { RevisionCalendarView } from "./RevisionCalendarView";

export const metadata: Metadata = { title: "Revision" };

export default function RevisionPage() {
  return (
    <Screen wide title="Revision" lead="Your revision calendar: what's due, what's coming up, and what you've revised.">
      <Toaster>
        <Suspense fallback={<Skeleton lines={5} label="Loading your revisions" />}>
          <RevisionLoaded />
        </Suspense>
      </Toaster>
    </Screen>
  );
}

async function RevisionLoaded() {
  const calendar = await loadRevisionCalendar();
  return <RevisionCalendarView calendar={calendar} />;
}
