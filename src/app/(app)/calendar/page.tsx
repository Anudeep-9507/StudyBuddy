import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadCalendar } from "@/lib/study-loop/server/calendar";
import { CalendarStudio } from "./CalendarStudio";

export const metadata: Metadata = { title: "Calendar" };

/** Calendar: the Stitch "StudyBuddy — Calendar" screen. The top bar's Calendar tab points here. */
export default function CalendarPage() {
  return (
    <Toaster>
      <Suspense fallback={<CalendarLoading />}>
        <CalendarLoaded />
      </Suspense>
      <RoamingBuddy />
    </Toaster>
  );
}

async function CalendarLoaded() {
  const data = await loadCalendar();
  return <CalendarStudio data={data} />;
}

function CalendarLoading() {
  return (
    <main id="main" className="st-main" aria-busy="true">
      <div className="st-card">
        <Skeleton lines={6} label="Loading your calendar" />
      </div>
    </main>
  );
}
