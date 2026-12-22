import type { Metadata } from "next";
import { Suspense } from "react";
import { ZoneHead } from "@/components/shell/ZoneHead";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadToday } from "@/lib/study-loop/server/queries";
import { TodayStudio } from "./TodayStudio";

export const metadata: Metadata = { title: "Today" };

/**
 * Today: the Desk spread. Left page is the day (commitment, plan, this week); right page is the work
 * (focus slab, revision inbox). Folds into one column below 1100px via desk.css.
 */
export default function TodayPage() {
  return (
    <Toaster>
      <Suspense fallback={<TodayLoading />}>
        <TodayLoaded />
      </Suspense>
    </Toaster>
  );
}

async function TodayLoaded() {
  const data = await loadToday();
  return <TodayStudio data={data} />;
}

function TodayLoading() {
  return (
    <main id="main" className="sb-spread" aria-busy="true">
      <div className="sb-page">
        <section className="sb-zone sb-zone-day">
          <Skeleton lines={3} label="Loading today" />
        </section>
        <section className="sb-zone sb-zone-agenda">
          <ZoneHead label={"Today\u2019s plan"} />
          <Skeleton lines={4} />
        </section>
      </div>
      <div className="sb-spine" aria-hidden="true" />
      <div className="sb-page">
        <section className="sb-zone sb-zone-revision">
          <ZoneHead label="Revision" />
          <Skeleton lines={3} />
        </section>
      </div>
    </main>
  );
}
