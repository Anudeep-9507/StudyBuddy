"use client";

import { useEffect } from "react";
import { Buddy, Button } from "@/components/ui";

/** Shown in place of a screen whose data could not be read. The top bar stays, so the student can move on. */
export default function ScreenError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="sb-screen" style={{ alignItems: "center", textAlign: "center" }}>
      <Buddy mood="curious" size={96} />
      <h1 className="sb-screen-title">This screen didn&rsquo;t load</h1>
      <p className="sb-screen-lead">Your study data is safe. Check your connection and try again.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
