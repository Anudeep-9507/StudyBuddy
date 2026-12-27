import type { Metadata } from "next";
import { cacheLife, prefetch } from "next/cache";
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
                <Skeleton lines={5} label="Loading" />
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

/**
 * The syllabus, kept only in the student's own browser for a minute. That lets a tab about to be opened load
 * it first (TabLink), so the click finds it there. Every action that changes it calls revalidatePath(), which empties it.
 */
async function readSyllabus() {
  "use cache: private";
  cacheLife({ stale: 60 });
  const [viewer, subjects, tests] = await Promise.all([getViewer(), loadSyllabus(), loadTestCard()]);
  return { subjects, tests, today: localDate(new Date(), viewer.timezone || "UTC") };
}

async function SyllabusLoaded() {
  // Not in the shell every tab loads by itself, only for a tab about to be opened.
  await prefetch();
  const { subjects, tests, today } = await readSyllabus();
  return (
    <SyllabusStudio
      subjects={subjects}
      today={today}
      belowSubjects={tests === "unasked" ? <TestQuestion /> : tests && <TestCard data={tests} />}
    />
  );
}
