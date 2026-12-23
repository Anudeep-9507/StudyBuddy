import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { RoamingBuddy } from "./RoamingBuddy";

/**
 * A secondary screen: an h1 title, an optional lead line, the content, and Buddy roaming over it.
 * `wide` lets the content use the full frame; otherwise it stays one 720px column.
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
