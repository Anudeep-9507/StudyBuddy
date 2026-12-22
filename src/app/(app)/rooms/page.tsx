import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { getViewer } from "@/lib/auth/viewer";
import { RoomsStudio } from "./RoomsStudio";

export const metadata: Metadata = { title: "Rooms" };

/** Rooms, from the Stitch "StudyBuddy — Rooms" screen: the live room you're in, its timer, and the room directory. */
export default function RoomsPage() {
  return (
    <Toaster>
      <Suspense fallback={<RoomsLoading />}>
        <RoomsLoaded />
      </Suspense>
      <RoamingBuddy />
    </Toaster>
  );
}

async function RoomsLoaded() {
  const viewer = await getViewer();
  return <RoomsStudio viewerName={viewer.name} />;
}

function RoomsLoading() {
  return (
    <main id="main" className="rm-main" aria-busy="true">
      <Skeleton lines={6} label="Loading rooms" />
    </main>
  );
}
