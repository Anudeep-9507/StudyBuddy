import type { ReactNode } from "react";
import { TabBar } from "./MainNav";
import { TopBar, type Viewer } from "./TopBar";

/**
 * The frame every signed-in screen sits in: top bar, the screen, and the bottom tab bar on tablet and mobile.
 * Screens render their own <main id="main"> (the Desk spread on Today, <Screen> elsewhere).
 */
export function AppShell({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  return (
    <div className="sb-desk sb-app">
      <a className="sb-skip" href="#main">
        Skip to content
      </a>
      <TopBar viewer={viewer} />
      {children}
      <TabBar />
    </div>
  );
}
