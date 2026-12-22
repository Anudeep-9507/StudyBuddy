import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadRevisionTable } from "@/lib/study-loop/server/revision-table";
import { RevisionStudio } from "./RevisionStudio";

export const metadata: Metadata = { title: "Revision" };

/** Spaced Revision: the Stitch table of studied topics and their reps. Buddy roams below, as on every screen. */
export default function RevisionPage() {
  return (
    <>
      <main id="main" className="st-main">
        <Toaster>
          <Suspense fallback={<Skeleton lines={6} label="Loading your revisions" />}>
            <RevisionLoaded />
          </Suspense>
        </Toaster>
      </main>
      <RoamingBuddy />
    </>
  );
}

async function RevisionLoaded() {
  const data = await loadRevisionTable();
  return <RevisionStudio data={data} />;
}
