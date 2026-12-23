"use client";

import { useEffect, useState } from "react";
import { Icon, Modal, type IconName } from "@/components/ui";
import { ClickWord } from "@/components/ui/ClickWord";
import { clockTime, daysBetween, weekdayShort, type ISODate } from "@/lib/study-loop/dates";
import { loadSlotHistory, loadDayHistory, type HistoryLine } from "@/lib/study-loop/server/activity-actions";
import type { ActivityKind } from "@/lib/study-loop/server/activity";
import type { ActionResult } from "@/lib/study-loop/server/actions";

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

/** What a slot-only timeline calls each kind of line, since the slot's name is already the heading. */
const SLOT_WORD: Partial<Record<ActivityKind, string>> = {
  block_added: "Added to the plan",
  block_edited: "Edited",
  block_moved: "Day changed",
  block_reordered: "Reordered",
  block_deleted: "Deleted",
  block_done: "Marked done",
  block_skipped: "Skipped",
  timer_started: "Timer started",
};

function dayHeading(day: string, today: ISODate): string {
  const n = daysBetween(today, day as ISODate);
  if (n === 0) return "Today";
  if (n === -1) return "Yesterday";
  if (n === 1) return "Tomorrow";
  return `${weekdayShort(day as ISODate)} ${Number(day.slice(8))}`;
}

const clockOf = (iso: string) => clockTime(new Date(iso));

/** Loads history while `enabled`, again whenever `key` changes. */
function useHistory(enabled: boolean, key: string, load: () => Promise<ActionResult<{ lines: HistoryLine[] }>>) {
  const [state, setState] = useState<{ key: string; lines: HistoryLine[] } | { key: string; error: string } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void load().then((res) => {
      if (live) setState(res.ok ? { key, lines: res.lines } : { key, error: res.error });
    });
    return () => {
      live = false;
    };
    // `load` is rebuilt every render; `key` says when it would load something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  return {
    loading: !state || state.key !== key,
    lines: state && "lines" in state ? state.lines : [],
    error: state && "error" in state ? state.error : null,
  };
}

/** History lines on a vertical rail, newest first. Grouped by the time they happened when they span days. */
function Timeline({ lines, today, slotView }: { lines: HistoryLine[]; today: ISODate; slotView?: boolean }) {
  const groups: { day: string; lines: HistoryLine[] }[] = [];
  for (const l of lines) {
    // Grouped by the day it happened on, which can differ from the day the line is about.
    const on = new Date(l.at).toLocaleDateString("en-CA");
    const last = groups[groups.length - 1];
    if (last?.day === on) last.lines.push(l);
    else groups.push({ day: on, lines: [l] });
  }
  const showDays = groups.length > 1 || (groups[0] && groups[0].day !== today);
  return (
    <div className="st-timeline-log">
      {groups.map((g) => (
        <section key={g.day} aria-label={dayHeading(g.day, today)}>
          {showDays && <h3 className="st-history-day">{dayHeading(g.day, today)}</h3>}
          <ol className="st-history-list">
            {g.lines.map((l) => (
              <li key={l.id} className={`st-history-item ${TONE[l.kind] ?? ""}`}>
                <span className="st-history-icon" aria-hidden="true">
                  <Icon name={ICON[l.kind] ?? "clock"} size={14} />
                </span>
                <div className="st-history-text">
                  <span className="st-history-title">{slotView ? (SLOT_WORD[l.kind] ?? l.title) : l.title}</span>
                  {l.detail && <span className="st-history-detail">{l.detail}</span>}
                  {slotView && l.kind === "timer_started" && l.detail == null && <span className="st-history-detail">{l.title}</span>}
                </div>
                <time className="st-history-time" dateTime={l.at}>
                  {clockOf(l.at)}
                </time>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Status({ loading, error, empty }: { loading: boolean; error: string | null; empty: string | null }) {
  if (loading)
    return (
      <p className="st-history-empty" role="status">
        Loading history&hellip;
      </p>
    );
  if (error)
    return (
      <p className="st-plan-error" role="alert">
        {error}
      </p>
    );
  return empty ? <p className="st-history-empty">{empty}</p> : null;
}

/** One slot's history. `none` once it has loaded and there is nothing in it. */
export function useSlotHistory(planItemId: string | null, version: string) {
  const history = useHistory(!!planItemId, `${planItemId}|${version}`, () => loadSlotHistory(planItemId ?? ""));
  return { ...history, none: !history.loading && !history.error && !history.lines.length };
}

/** One slot's story, shown beside its edit form: added, edited, moved, timed, finished. */
export function SlotHistory({ history: { loading, lines, error }, today }: { history: ReturnType<typeof useSlotHistory>; today: ISODate }) {
  return (
    <aside className="st-slot-history" aria-label="This slot's history">
      <h3 className="st-slot-history-title">
        <Icon name="later" size={14} />
        History
      </h3>
      <Status loading={loading} error={error} empty={null} />
      {!loading && !error && lines.length > 0 && <Timeline lines={lines} today={today} slotView />}
    </aside>
  );
}

type Filter = "all" | "schedule" | "timer";

/** The history of changes to one day's schedule and focus mode, newest first. */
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
  const [filter, setFilter] = useState<Filter>("all");
  const { loading, lines, error } = useHistory(open, `${day}|${version}`, () => loadDayHistory(day));
  const shown = lines.filter((l) =>
    filter === "all" ? true : filter === "timer" ? l.kind.startsWith("timer_") : !l.kind.startsWith("timer_"),
  );
  const label = dayHeading(day, today);

  return (
    <Modal
      open={open}
      title="Schedule history"
      description={
        <>
          Every change to {label === "Today" || label === "Tomorrow" ? label.toLowerCase() : label}&rsquo;s slots and focus mode, newest first. <ClickWord /> a slot to
          see its own timeline.
        </>
      }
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
        <Status
          loading={loading}
          error={error}
          empty={
            shown.length
              ? null
              : lines.length
                ? "Nothing of this kind yet."
                : "No changes yet. Adding, editing, moving or deleting a slot, and starting, pausing or finishing the timer, shows up here."
          }
        />
        {!loading && !error && shown.length > 0 && <Timeline lines={shown} today={today} />}
      </div>
    </Modal>
  );
}
