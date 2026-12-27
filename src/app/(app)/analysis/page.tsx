import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadAnalysis } from "@/lib/study-loop/server/analysis";
import { AnalysisStudio } from "./AnalysisStudio";

export const metadata: Metadata = { title: "Analysis" };

/**
 * Where the focus went, at a glance. `?view=day|week|month|year&day=<any day in it>` picks the period; the address alone
 * is this week. Opened from the goal card on Today.
 */
export default function AnalysisPage({ searchParams }: PageProps<"/analysis">) {
  return (
    <Toaster>
      <main id="main" className="st-main">
        <Suspense fallback={<Skeleton lines={6} label="Loading your analysis" />}>
          <AnalysisLoaded searchParams={searchParams} />
        </Suspense>
      </main>
      {/* His place is beside the note about what he noticed. */}
      <RoamingBuddy home=".an-perch" />
    </Toaster>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function AnalysisLoaded({ searchParams }: Pick<PageProps<"/analysis">, "searchParams">) {
  const query = await searchParams;
  return <AnalysisStudio data={await loadAnalysis({ view: one(query.view), day: one(query.day) })} />;
}
