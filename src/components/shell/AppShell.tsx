import { Suspense, type ReactNode } from "react";
import type { Viewer } from "@/lib/auth/types";
import { StreakMoments } from "@/components/streak/StreakMoments";
import { RoomIntro } from "@/components/rooms/RoomIntro";
import { TourGuide } from "@/components/tour/TourGuide";
import { loadAimProgress } from "@/lib/study-loop/server/closer";
import { loadGoalDays } from "@/lib/study-loop/server/goal-day";
import { loadNoticeData } from "@/lib/study-loop/server/notices";
import { DayChange } from "./DayChange";
import { TabBar } from "./MainNav";
import { RoomCues } from "./RoomCues";
import { TimerAlarm } from "./TimerAlarm";
import { TopBar } from "./TopBar";
import { ViewerProvider } from "./ViewerProvider";

/**
 * The frame every signed-in screen sits in: top bar, the screen, and the bottom tab bar on tablet and mobile.
 * Screens render their own <main id="main"> (the Desk spread on Today, <Screen> elsewhere).
 * `viewer` is the unawaited session read; Client Components read it with useViewer() behind a Suspense boundary.
 */
export function AppShell({ viewer, children }: { viewer: Promise<Viewer>; children: ReactNode }) {
  return (
    <ViewerProvider viewer={viewer}>
      <div className="sb-desk sb-app">
        <a className="sb-skip" href="#main">
          Skip to content
        </a>
        <TopBar />
        {children}
        <TabBar
          revisionsDue={
            <Suspense fallback={null}>
              <RevisionsDue />
            </Suspense>
          }
        />
        <TimerAlarm />
        <RoomCues />
        <Suspense fallback={null}>
          <DayChange />
        </Suspense>
        <Suspense fallback={null}>
          <LoadedMoments />
        </Suspense>
        <Suspense fallback={null}>
          <RoomIntro />
        </Suspense>
        <TourGuide />
      </div>
    </ViewerProvider>
  );
}

/** Buddy's pop-ups: the streak, and the snapshot of the day's goal. */
async function LoadedMoments() {
  const [days, aim] = await Promise.all([loadGoalDays(), loadAimProgress()]);
  return <StreakMoments days={days} aim={aim} />;
}

/** The number on the Revision tab: topics due today or overdue. */
async function RevisionsDue() {
  const { revisions } = await loadNoticeData();
  if (!revisions.length) return null;
  return (
    <span className="sb-tab-badge">
      {revisions.length > 99 ? "99+" : revisions.length}
      <span className="sr-only"> due, </span>
    </span>
  );
}
