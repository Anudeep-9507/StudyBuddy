import { Suspense, type ReactNode } from "react";
import type { Viewer } from "@/lib/auth/types";
import { TourGuide } from "@/components/tour/TourGuide";
import { DayChange } from "./DayChange";
import { TabBar } from "./MainNav";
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
        <TabBar />
        <TimerAlarm />
        <Suspense fallback={null}>
          <DayChange />
        </Suspense>
        <TourGuide />
      </div>
    </ViewerProvider>
  );
}
