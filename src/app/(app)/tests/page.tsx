import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadTestTracker } from "@/lib/study-loop/server/test-tracker";
import { TestStudio } from "./TestStudio";

export const metadata: Metadata = { title: "Test tracker" };

/** The student's tests and results. Only for students who said on Syllabus (or in Settings) that they take tests. */
export default function TestsPage() {
  return (
    <>
      <main id="main" className="st-main">
        <Toaster>
          <Suspense fallback={<Skeleton lines={6} label="Loading your tests" />}>
            <TestsLoaded />
          </Suspense>
        </Toaster>
      </main>
      <RoamingBuddy />
    </>
  );
}

async function TestsLoaded() {
  return <TestStudio data={await loadTestTracker()} />;
}
