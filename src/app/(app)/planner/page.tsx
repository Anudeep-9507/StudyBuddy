import type { Metadata } from "next";
import { Suspense } from "react";
import { Screen } from "@/components/shell/Screen";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadPlanner } from "@/lib/study-loop/server/planner";
import { PlannerView } from "./PlannerView";

export const metadata: Metadata = { title: "Planner" };

export default function PlannerPage({ searchParams }: PageProps<"/planner">) {
  return (
    <Screen wide title="Planner" lead="To-dos, study targets and the blocks that make up your day.">
      <Toaster>
        <Suspense fallback={<Skeleton lines={6} label="Loading your plan" />}>
          <PlannerLoaded searchParams={searchParams} />
        </Suspense>
      </Toaster>
    </Screen>
  );
}

async function PlannerLoaded({ searchParams }: { searchParams: PageProps<"/planner">["searchParams"] }) {
  const { date } = await searchParams;
  const data = await loadPlanner(typeof date === "string" ? date : undefined);
  return <PlannerView data={data} />;
}
