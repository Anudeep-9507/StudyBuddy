import type { Metadata } from "next";
import { cacheLife, prefetch } from "next/cache";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadRevisionTable } from "@/lib/study-loop/server/revision-table";
import { RevisionStudio } from "./RevisionStudio";

export const metadata: Metadata = { title: "Revision" };

/**
 * Spaced Revision: the Stitch table of studied topics and their reps. Buddy roams below, as on every screen.
 * `?add=<any>&subject=<id>&topic=<id>` opens "Add topics to revision" with them picked; each new `add` opens it afresh.
 */
export default function RevisionPage({ searchParams }: PageProps<"/revision">) {
  return (
    <>
      <main id="main" className="st-main">
        <Toaster>
          <Suspense fallback={<Skeleton lines={6} label="Loading" />}>
            <RevisionLoaded searchParams={searchParams} />
          </Suspense>
        </Toaster>
      </main>
      <RoamingBuddy />
    </>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/**
 * The revision table, kept only in the student's own browser for a minute. That lets a tab about to be opened load
 * it first (TabLink), so the click finds it there. Every action that changes it calls revalidatePath(), which empties it.
 */
async function readRevisions() {
  "use cache: private";
  cacheLife({ stale: 60 });
  return loadRevisionTable();
}

async function RevisionLoaded({ searchParams }: Pick<PageProps<"/revision">, "searchParams">) {
  // Not in the shell every tab loads by itself, only for a tab about to be opened.
  await prefetch();
  const [data, query] = await Promise.all([readRevisions(), searchParams]);
  const add = one(query.add);
  return <RevisionStudio key={add} data={data} prefill={add ? { subjectId: one(query.subject), topicId: one(query.topic) } : undefined} />;
}
