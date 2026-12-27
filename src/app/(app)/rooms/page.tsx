import type { Metadata } from "next";
import { Suspense } from "react";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { Toaster } from "@/components/study-loop/Toaster";
import { Skeleton } from "@/components/ui";
import { loadInvite, loadRooms } from "@/lib/rooms/server/queries";
import { RoomsStudio } from "./RoomsStudio";

export const metadata: Metadata = { title: "Rooms" };

/** Always read again: rooms and friends are saved from the browser, which doesn't empty the router's memory (see next.config.ts). */
export const unstable_dynamicStaleTime = 0;

/**
 * Rooms, in the layout of the Stitch "StudyBuddy — Rooms" screen: the room you sit in, its shared timer, your desk
 * and study mates, and the room directory. An invite link is /rooms?invite=<code>.
 */
export default function RoomsPage({ searchParams }: PageProps<"/rooms">) {
  return (
    <Toaster>
      <Suspense fallback={<RoomsLoading />}>
        <RoomsLoaded searchParams={searchParams} />
      </Suspense>
      <RoamingBuddy />
    </Toaster>
  );
}

async function RoomsLoaded({ searchParams }: Pick<PageProps<"/rooms">, "searchParams">) {
  const [data, invite] = await Promise.all([
    loadRooms(),
    searchParams.then(({ invite }) => (typeof invite === "string" && invite.trim() ? loadInvite(invite) : null)),
  ]);
  return <RoomsStudio data={data} invite={invite} />;
}

function RoomsLoading() {
  return (
    <main id="main" className="rm-main" aria-busy="true">
      <h1 className="rm-title is-plain">Study rooms</h1>
      <div className="rm-work">
        <div className="rm-stage">
          <div className="rm-grid" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="rm-tile is-loading" />
            ))}
          </div>
        </div>
        <div className="rm-rail">
          <div className="rm-card">
            <Skeleton lines={4} label="Loading study rooms" />
          </div>
        </div>
      </div>
    </main>
  );
}
