import type { ReactNode } from "react";
import { RoamingBuddy } from "./RoamingBuddy";

/** A secondary screen: an h1 title, an optional lead line, the content, and Buddy roaming below it. */
export function Screen({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <>
      <main id="main" className="sb-screen">
        <header className="sb-screen-head">
          <h1 className="sb-screen-title">{title}</h1>
          {lead && <p className="sb-screen-lead">{lead}</p>}
        </header>
        <div className="sb-screen-body">{children}</div>
      </main>
      <RoamingBuddy />
    </>
  );
}
