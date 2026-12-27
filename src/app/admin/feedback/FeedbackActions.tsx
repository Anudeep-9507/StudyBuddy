"use client";

import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { deleteFeedback, setFeedbackDone } from "@/lib/admin/actions";
import { useRun } from "../useRun";

/** Replying needs an address, so it is only there for people who shared their profile. */
export function FeedbackActions({ id, done, replyTo }: { id: string; done: boolean; replyTo: string | null }) {
  const { run, busy } = useRun();
  const [asking, setAsking] = useState(false);
  return (
    <div className="ad-list-actions">
      {replyTo && (
        <a className="sb-btn sb-btn-soft sb-btn-sm" href={`mailto:${replyTo}?subject=${encodeURIComponent("Your StudyBuddy feedback")}`}>
          Reply by email
        </a>
      )}
      <Button size="sm" variant="soft" icon={done ? undefined : "check"} disabled={busy} onClick={() => run(setFeedbackDone(id, !done), done ? "Back under To read" : "Marked done")}>
        {done ? "Move back" : "Done"}
      </Button>
      <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsking(true)}>
        Delete
      </Button>
      {asking && (
        <Dialog
          open
          title="Delete this feedback?"
          body={"It can\u2019t be brought back. To keep it out of the way instead, mark it done."}
          confirmLabel="Delete"
          tone="danger"
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void run(deleteFeedback(id), "Feedback deleted");
          }}
        />
      )}
    </div>
  );
}
