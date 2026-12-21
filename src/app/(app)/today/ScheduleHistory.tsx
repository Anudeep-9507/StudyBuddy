"use client";

import { useEffect, useState } from "react";
import { Icon, Modal, type IconName } from "@/components/ui";
import { relativeDay, weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import { loadDayHistory, type HistoryLine } from "@/lib/study-loop/server/activity-actions";
import type { ActivityKind } from "@/lib/study-loop/server/activity";

const ICON: Record<ActivityKind, IconName> = {
  block_added: "plus",
  block_edited: "sparkle",
  block_moved: "calendar",
  block_reordered: "grip",
  block_deleted: "x",
  block_done: "check",
  block_skipped: "skip",
  timer_started: "play",
  timer_break: "coffee",
  timer_resumed: "play",
  timer_extended: "coffee",
  timer_restarted: "restart",
  timer_break_set: "coffee",
  timer_focus_changed: "book",
  timer_finished: "stop",
  goal_changed: "trophy",
};

const TONE: Partial<Record<ActivityKind, string>> = {
  block_deleted: "is-danger",
  block_done: "is-success",
  timer_finished: "is-success",
  timer_break: "is-rest",
  timer_extended: "is-rest",
  timer_break_set: "is-rest",
};

type Filter = "all" | "schedule" | "timer";

/** The history of changes to one day's schedule and focus timer, newest first. */
export function ScheduleHistory({
  open,
  day,
  today,
  version,
  onClose,
}: {
  open: boolean;
  day: ISODate;
  today: ISODate;
  /** Changes when the day's plan changes, so an open history reloads. */
  version: string;
  onClose: () => void;
}) {
  const [state, setState] = useState<{ key: string; lines: HistoryLine[] } | { key: string; error: string } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const key = `${day}|${version}`;

  useEffect(() => {
    if (!open) return;
    let live = true;
    void loadDayHistory(day).then((res) => {
      if (!live) return;
      setState(res.ok ? { key, lines: res.lines } : { key, error: res.error });
    });
    return () => {
      live = false;
    };
  }, [open, day, key]);

  const loading = !state || state.key !== key;
  const lines = state && "lines" in state ? state.lines : [];
  const shown = lines.filter((l) =>
    filter === "all" ? true : filter === "timer" ? l.kind.startsWith("timer_") : !l.kind.startsWith("timer_"),
  );
  const label = day === today ? "today" : relativeDay(day, today) === "tomorrow" ? "tomorrow" : `${weekdayShort(day)} ${Number(day.slice(8))}`;

  return (
    <Modal
      open={open}
      title="Schedule history"
      description={`Every change to ${label}\u2019s blocks and focus timer, newest first.`}
      size="md"
      onClose={onClose}
    >
      <div className="st-history">
        <div className="st-plan-kinds" role="group" aria-label="Show">
          {(
            [
              ["all", "Everything"],
              ["schedule", "Schedule"],
              ["timer", "Timer"],
            ] as const
          ).map(([f, text]) => (
            <button
              key={f}
              type="button"
              className={filter === f ? "st-btn st-btn-h8 st-btn-primary" : "st-btn st-btn-h8 st-btn-quiet"}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {text}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="st-history-empty" role="status">
            Loading history&hellip;
          </p>
        ) : state && "error" in state ? (
          <p className="st-plan-error" role="alert">
            {state.error}
          </p>
        ) : shown.length ? (
          <ol className="st-history-list">
            {shown.map((l) => (
              <li key={l.id} className={`st-history-item ${TONE[l.kind] ?? ""}`}>
                <span className="st-history-icon" aria-hidden="true">
                  <Icon name={ICON[l.kind] ?? "clock"} size={14} />
                </span>
                <div className="st-history-text">
                  <span className="st-history-title">{l.title}</span>
                  {l.detail && <span className="st-history-detail">{l.detail}</span>}
                </div>
                <time className="st-history-time" dateTime={l.at}>
                  {new Date(l.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="st-history-empty">
            {lines.length
              ? "Nothing of this kind yet."
              : "No changes yet. Adding, editing, moving or deleting a block, and starting, pausing or finishing the timer, shows up here."}
          </p>
        )}
      </div>
    </Modal>
  );
}
