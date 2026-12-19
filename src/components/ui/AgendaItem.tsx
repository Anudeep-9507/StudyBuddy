"use client";

import { cx } from "@/lib/cx";
import { Button } from "./Button";
import { Icon } from "./Icon";

export type AgendaKind = "session" | "revision" | "task" | "break";
export type AgendaStatus = "done" | "now" | "next" | "planned" | "skipped";

const KIND_WORD: Record<AgendaKind, string> = { session: "Study", revision: "Revision", task: "Task", break: "Break" };

/** One block of today's plan on the timeline. Render inside <ol className="sb-list">. Only `next` gets a primary button. */
export interface AgendaItemProps {
  time: string;
  kind?: AgendaKind;
  subject?: string;
  duration?: string;
  title: string;
  status?: AgendaStatus;
  note?: string;
  selected?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onReschedule?: () => void;
  onSkip?: () => void;
  className?: string;
}

export function AgendaItem({
  time,
  kind = "session",
  subject,
  duration,
  title,
  status = "planned",
  note,
  selected,
  onStart,
  onComplete,
  onReschedule,
  onSkip,
  className,
}: AgendaItemProps) {
  const open = status === "now" || status === "next";
  const startLabel = kind === "revision" ? "Start revision" : kind === "task" ? "Start" : "Start session";
  const showStart = status === "next" || status === "planned";
  const showRest = status !== "done" && status !== "skipped";

  return (
    <li className={cx("sb-agenda", `sb-agenda-${status}`, open && "is-open", selected && "is-selected", className)}>
      <span className="sb-agenda-time">{time}</span>
      <span className="sb-agenda-rail" aria-hidden="true">
        <span className="sb-agenda-node">{status === "done" && <Icon name="check" size={12} />}</span>
      </span>
      <div className="sb-agenda-body">
        <p className="sb-agenda-kicker">
          <span>{KIND_WORD[kind]}</span>
          {subject && <span>{` \u00b7 ${subject}`}</span>}
          {duration && <span>{` \u00b7 ${duration}`}</span>}
        </p>
        <p className="sb-agenda-title">{title}</p>
        {status === "now" && (
          <p className="sb-agenda-note">
            <span className="sb-live-dot sb-live-dot-primary" aria-hidden="true" />
            {note || "In focus now"}
          </p>
        )}
        {status === "done" && note && <p className="sb-agenda-note">{note}</p>}
        {status === "skipped" && <p className="sb-agenda-note">{note || "Skipped"}</p>}
        {(showStart || showRest) && (
          <div className="sb-agenda-actions">
            {showStart && (
              <Button size="sm" variant={status === "next" ? "primary" : "soft"} icon="play" onClick={onStart}>
                {startLabel}
              </Button>
            )}
            {showRest && (
              <>
                <Button size="sm" variant="ghost" icon="check" onClick={onComplete}>
                  Done
                </Button>
                <Button size="sm" variant="ghost" icon="later" onClick={onReschedule}>
                  Later
                </Button>
                {status !== "now" && (
                  <Button size="sm" variant="ghost" icon="skip" onClick={onSkip}>
                    Skip
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
