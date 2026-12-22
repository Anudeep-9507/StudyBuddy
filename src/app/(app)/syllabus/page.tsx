import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { TestCard } from "@/components/tests/TestCard";
import { TestQuestion } from "@/components/tests/TestQuestion";
import { Skeleton } from "@/components/ui";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import { loadSyllabus } from "@/lib/study-loop/server/syllabus";
import { loadTestCard } from "@/lib/study-loop/server/test-tracker";
import { SyllabusStudio } from "./SyllabusStudio";
import "./syllabus.css";

export const metadata: Metadata = { title: "Syllabus" };

export default function SyllabusPage() {
  return (
    <>
      <main id="main">
        <Toaster>
          <Suspense
            fallback={
              <div className="sy">
                <h1 className="sy-title">Syllabus</h1>
                <Skeleton lines={5} label="Loading your syllabus" />
              </div>
            }
          >
            <SyllabusLoaded />
          </Suspense>
        </Toaster>
      </main>
      <RoamingBuddy />
    </>
  );
}

async function SyllabusLoaded() {
  const [viewer, subjects, tests] = await Promise.all([getViewer(), loadSyllabus(), loadTestCard()]);
  return (
    <SyllabusStudio
      subjects={subjects}
      today={localDate(new Date(), viewer.timezone || "UTC")}
      belowSubjects={tests === "unasked" ? <TestQuestion /> : tests && <TestCard data={tests} />}
    />
  );
}
