"use client";

import { cx } from "@/lib/cx";
import { formatClock } from "@/lib/format";
import { Icon } from "./Icon";

export interface FocusSegment {
  kind: "focus" | "break";
  minutes?: number;
  state?: "done" | "current" | "upcoming";
  /** 0 to 1, for the current segment. */
  progress?: number;
}

/** The focus slab: the only dark block on Today. Controlled: your timer state drives remaining and status. */
export interface FocusTimerProps {
  /** Seconds left in the current segment (or elapsed, for a stopwatch). */
  remaining: number;
  status?: "idle" | "running" | "paused";
  mode?: "focus" | "break";
  technique?: string;
  subject?: string;
  topic?: string;
  segments?: FocusSegment[];
  trackLabel?: string;
  breakNote?: string;
  compact?: boolean;
  onStart?: () => void;
  onPause?: () => void;
  onFinish?: () => void;
  onSubjectClick?: () => void;
  className?: string;
}

export function FocusTimer({
  remaining,
  status = "idle",
  mode = "focus",
  technique,
  subject,
  topic,
  segments = [],
  trackLabel,
  breakNote,
  compact,
  onStart,
  onPause,
  onFinish,
  onSubjectClick,
  className,
}: FocusTimerProps) {
  const eyebrow = mode === "break" ? "Break" : status === "idle" ? "Ready to focus" : status === "paused" ? "Paused" : "Focusing";
  return (
    <section
      className={cx("sb-focus", `sb-focus-mode-${mode}`, `sb-focus-${status}`, compact && "sb-focus-compact", className)}
      aria-label="Focus timer"
    >
      <div className="sb-focus-top">
        <p className="sb-eyebrow sb-focus-eyebrow">{eyebrow}</p>
        {technique && <p className="sb-focus-technique">{technique}</p>}
      </div>
      <p className="sb-focus-time" role="timer" aria-live="off">
        {formatClock(remaining)}
      </p>
      <button
        type="button"
        className="sb-focus-subject"
        onClick={onSubjectClick}
        aria-label={`Change subject and topic: ${subject ?? ""}, ${topic ?? ""}`}
      >
        <span className="sb-focus-subject-name">{subject || "Pick a subject"}</span>
        {topic && <span className="sb-focus-topic">{topic}</span>}
        <Icon name="down" size={16} />
      </button>
      {segments.length > 0 && (
        <div className="sb-focus-track" role="img" aria-label={trackLabel || "Session plan"}>
          {segments.map((s, i) => (
            <span
              key={i}
              className={cx("sb-seg", `sb-seg-${s.kind}`, `sb-seg-${s.state ?? "upcoming"}`)}
              style={{ flexGrow: s.minutes || 1 }}
            >
              {s.state === "current" && s.progress != null && (
                <span className="sb-seg-fill" style={{ width: `${Math.round(s.progress * 100)}%` }} />
              )}
            </span>
          ))}
        </div>
      )}
      {breakNote && (
        <p className="sb-focus-breaknote">
          <Icon name="coffee" size={16} />
          {breakNote}
        </p>
      )}
      <div className="sb-focus-controls">
        {status === "idle" ? (
          <button type="button" className="sb-focus-btn sb-focus-btn-main" onClick={onStart}>
            <Icon name="play" size={18} />
            Start focus
          </button>
        ) : (
          <>
            {status === "running" ? (
              <button type="button" className="sb-focus-btn sb-focus-btn-main" onClick={onPause}>
                <Icon name="pause" size={18} />
                Pause
              </button>
            ) : (
              <button type="button" className="sb-focus-btn sb-focus-btn-main" onClick={onStart}>
                <Icon name="play" size={18} />
                Resume
              </button>
            )}
            <button type="button" className="sb-focus-btn" onClick={onFinish}>
              <Icon name="stop" size={16} />
              Finish
            </button>
          </>
        )}
      </div>
    </section>
  );
}
