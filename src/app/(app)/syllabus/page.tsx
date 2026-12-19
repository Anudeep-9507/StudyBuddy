import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import { loadSyllabus } from "@/lib/study-loop/server/syllabus";
import { SyllabusTree } from "./SyllabusTree";

export const metadata: Metadata = { title: "Syllabus" };

export default function SyllabusPage() {
  return (
    <Screen wide title="Syllabus" lead="Subjects, chapters and topics, with how much you've covered and revised.">
      <Toaster>
        <Suspense fallback={<Skeleton lines={5} label="Loading your syllabus" />}>
          <SyllabusLoaded />
        </Suspense>
      </Toaster>
    </Screen>
  );
}

async function SyllabusLoaded() {
  const [viewer, subjects] = await Promise.all([getViewer(), loadSyllabus()]);
  return <SyllabusTree subjects={subjects} today={localDate(new Date(), viewer.timezone || "UTC")} />;
}
