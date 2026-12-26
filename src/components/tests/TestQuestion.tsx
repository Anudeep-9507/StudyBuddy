"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { reach } from "@/lib/study-loop/reach";
import { saveTakesTests } from "@/lib/study-loop/server/test-actions";
import "./tests.css";

/**
 * Under the subjects on Syllabus: asks once whether the student takes tests. Yes puts the test tracker card here
 * instead; No leaves nothing, and Settings can change it.
 */
export function TestQuestion() {
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);

  const reply = async (yes: boolean) => {
    setBusy(true);
    const res = await reach(saveTakesTests(yes));
    setBusy(false);
    if (!res.ok) toaster.show({ tone: "danger", title: res.error });
    else if (!yes) toaster.show({ tone: "success", title: "Okay. You can turn on the test tracker in Settings any time." });
  };

  return (
    <section aria-labelledby="test-question" className="sy-card sy-subjects">
      <div>
        <h2 id="test-question" className="tt-ask-title">Do you take any tests?</h2>
        <p className="sy-meta">Mock tests, class tests, any test. Keep the dates and results in one place.</p>
      </div>
      <div className="tt-ask-actions">
        <button type="button" className="st-btn st-btn-h9 st-btn-primary" disabled={busy} onClick={() => void reply(true)}>
          Yes, I do
        </button>
        <button type="button" className="st-btn st-btn-h9 st-btn-quiet" disabled={busy} onClick={() => void reply(false)}>
          No
        </button>
      </div>
    </section>
  );
}
