import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { RoamingBuddy } from "./RoamingBuddy";

/**
 * A secondary screen: an h1 title, an optional lead line, the content, and Buddy roaming below it.
 * `wide` lets the content use the full frame, usually as a <ScreenSpread>; otherwise it stays one 720px column.
 */
export function Screen({ title, lead, wide, children }: { title: string; lead?: string; wide?: boolean; children: ReactNode }) {
  return (
    <>
      <main id="main" className="sb-screen">
        <header className="sb-screen-head">
          <h1 className="sb-screen-title">{title}</h1>
          {lead && <p className="sb-screen-lead">{lead}</p>}
        </header>
        <div className={cx("sb-screen-body", wide && "is-wide")}>{children}</div>
      </main>
      <RoamingBuddy />
    </>
  );
}

/**
 * The Desk spread for secondary screens: the working page on the left, the supporting page on the right,
 * either side of the hairline spine. Folds into one column (main first) under 1100px.
 */
export function ScreenSpread({ main, aside, asideLabel }: { main: ReactNode; aside: ReactNode; asideLabel?: string }) {
  return (
    <div className="sb-screen-spread">
      <div className="sb-screen-page">{main}</div>
      <div className="sb-spine" aria-hidden="true" />
      <aside className="sb-screen-page" aria-label={asideLabel}>
        {aside}
      </aside>
    </div>
  );
}
