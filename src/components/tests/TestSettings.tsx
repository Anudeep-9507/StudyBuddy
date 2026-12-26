"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card } from "@/components/ui";
import { reach } from "@/lib/study-loop/reach";
import { saveTakesTests } from "@/lib/study-loop/server/test-actions";
import type { TestAnswer } from "@/lib/study-loop/server/test-tracker";

/** Whether the test tracker shows, for changing the answer given on Syllabus. */
export function TestSettings({ answer }: { answer: TestAnswer }) {
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);
  if (!answer) return null;

  const pick = async (yes: boolean) => {
    if (answer === (yes ? "yes" : "no")) return;
    setBusy(true);
    const res = await reach(saveTakesTests(yes));
    setBusy(false);
    toaster.show(
      res.ok
        ? { tone: "success", title: yes ? "Test tracker is on. Open it from Syllabus." : "Test tracker is hidden. Your tests are kept." }
        : { tone: "danger", title: res.error },
    );
  };

  return (
    <Card title="Tests" subtitle="Do you take any tests? Yes puts the test tracker on Syllabus. No hides it and keeps your tests.">
      <div className="sb-option-row" role="group" aria-label="Do you take any tests?">
        <Button variant="ghost" selected={answer === "yes"} disabled={busy} onClick={() => void pick(true)}>
          Yes
        </Button>
        <Button variant="ghost" selected={answer === "no"} disabled={busy} onClick={() => void pick(false)}>
          No
        </Button>
      </div>
    </Card>
  );
}
