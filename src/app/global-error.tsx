"use client";

import { useEffect } from "react";
import { Buddy, Button } from "@/components/ui";

/** The last resort, when even the frame around every page failed. It replaces that frame, so it brings its own. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" data-theme="light">
      <body>
        <title>Something went wrong · StudyBuddy</title>
        <main id="main" className="sb-screen" style={{ alignItems: "center", textAlign: "center" }}>
          <Buddy mood="curious" size={96} />
          <h1 className="sb-screen-title">StudyBuddy didn&rsquo;t load</h1>
          <p className="sb-screen-lead">Your study data is safe. Check your connection and try again.</p>
          <Button onClick={() => retry()}>Try again</Button>
        </main>
      </body>
    </html>
  );
}
