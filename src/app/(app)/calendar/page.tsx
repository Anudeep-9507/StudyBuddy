import type { Metadata } from "next";
import { cacheLife, prefetch } from "next/cache";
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

/**
 * The calendar, kept only in the student's own browser for a minute. That lets a tab about to be opened load
 * it first (TabLink), so the click finds it there. Every action that changes it calls revalidatePath(), which empties it.
 */
async function readCalendar() {
  "use cache: private";
  cacheLife({ stale: 60 });
  return loadCalendar();
}

async function CalendarLoaded() {
  // Not in the shell every tab loads by itself, only for a tab about to be opened.
  await prefetch();
  const data = await readCalendar();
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
