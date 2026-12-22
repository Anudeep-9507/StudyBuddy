import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadTopicNote } from "@/lib/study-loop/server/topic-note";
import { NoteEditor } from "./NoteEditor";

export const metadata: Metadata = { title: "Note" };

/**
 * One topic's note, opened from the Revision table: a title and a description. The topic is a query (`?topic=<id>`),
 * so the page keeps the static shell the other screens have.
 */
export default function NotePage({ searchParams }: PageProps<"/revision/notes">) {
  return (
    <>
      <main id="main" className="st-main">
        <Toaster>
          <Suspense fallback={<Skeleton lines={6} label="Loading your note" />}>
            <NoteLoaded searchParams={searchParams} />
          </Suspense>
        </Toaster>
      </main>
      <RoamingBuddy />
    </>
  );
}

async function NoteLoaded({ searchParams }: Pick<PageProps<"/revision/notes">, "searchParams">) {
  const { topic } = await searchParams;
  const data = typeof topic === "string" ? await loadTopicNote(topic) : null;
  if (!data) notFound();
  return <NoteEditor key={data.topicId} data={data} />;
}
