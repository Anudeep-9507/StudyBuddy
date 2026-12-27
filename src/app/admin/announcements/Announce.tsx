"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Dialog, Icon, Select } from "@/components/ui";
import { announce, endAnnouncement } from "@/lib/admin/actions";
import { useRun } from "../useRun";

const MAX = 280;
const DAYS = [
  { value: "1", label: "1 day" },
  { value: "3", label: "3 days" },
  { value: "7", label: "1 week" },
  { value: "30", label: "30 days" },
];

export function LiveAnnouncement({ message, until }: { message: string; until: string }) {
  const { run, busy } = useRun();
  return (
    <section className="st-card" aria-label="Showing now">
      <h2 className="st-card-title">Showing now</h2>
      <p className="ad-comment">{message}</p>
      <div className="ad-form-end">
        <span className="st-meta">Until {until}</span>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => run(endAnnouncement(), "Taken down")}>
          Take down
        </Button>
      </div>
    </section>
  );
}

export function AnnounceForm({ replaces }: { replaces: boolean }) {
  const { run, busy } = useRun();
  const id = useId();
  const [message, setMessage] = useState("");
  const [days, setDays] = useState("3");
  const [asking, setAsking] = useState(false);

  function ask(e: FormEvent) {
    e.preventDefault();
    if (message.trim()) setAsking(true);
  }
  async function post() {
    setAsking(false);
    if (await run(announce(message.trim(), Number(days)), "Announcement posted")) setMessage("");
  }
  return (
    <form className="st-card ad-form" onSubmit={ask}>
      <h2 className="st-card-title">New announcement</h2>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-text`}>
          Message
        </label>
        <textarea
          id={`${id}-text`}
          className="sb-input ad-textarea"
          rows={3}
          maxLength={MAX}
          value={message}
          placeholder="StudyBuddy will be down for 10 minutes on Sunday at 6 AM."
          onChange={(e) => setMessage(e.target.value)}
          aria-describedby={`${id}-left`}
        />
        <p className="sb-hint" id={`${id}-left`}>
          {MAX - message.length} characters left
        </p>
      </div>
      <div className="sb-field">
        <label className="sb-label" htmlFor={`${id}-days`}>
          Show it for
        </label>
        <Select id={`${id}-days`} value={days} options={DAYS} onChange={setDays} />
      </div>
      <div className="ad-form-end">
        <Button type="submit" disabled={busy || !message.trim()}>
          Post
        </Button>
      </div>
      <Dialog
        open={asking}
        title="Show this to everyone?"
        body={replaces ? "It takes the place of the one showing now." : undefined}
        confirmLabel="Post"
        onCancel={() => setAsking(false)}
        onConfirm={post}
      >
        <p className="ad-comment ad-preview">
          <Icon name="bell" size={16} />
          {message.trim()}
        </p>
      </Dialog>
    </form>
  );
}
