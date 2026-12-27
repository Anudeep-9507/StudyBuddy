"use client";

import { useEffect, useState } from "react";
import { EmptyState, Icon, Modal, type IconName } from "@/components/ui";
import { daysBetween, relativeDay, type ISODate } from "@/lib/study-loop/dates";
import type { StoryEntry, StoryKind } from "@/lib/study-loop/day-story";
import { reach } from "@/lib/study-loop/reach";
import { loadDayHistory, loadSlotHistory } from "@/lib/study-loop/server/activity-actions";
import type { ActionResult } from "@/lib/study-loop/server/actions";

const ICON: Record<StoryKind, IconName> = {
  focus: "play",
  break: "coffee",
  added: "plus",
  moved: "calendar",
  changed: "clock",
  removed: "x",
  skipped: "skip",
};
const STATE = { now: "On now", done: "Done", stopped: "Stopped" };

/** Loads while `enabled`, again whenever `key` changes. */
function useLoaded<T extends object>(enabled: boolean, key: string, load: () => Promise<ActionResult<T>>) {
  const [state, setState] = useState<{ key: string; res: ActionResult<T> } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void reach(load()).then((res) => {
      if (live) setState({ key, res });
    });
    return () => {
      live = false;
    };
    // `load` is rebuilt every render; `key` says when it would load something new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  return state?.key === key ? state.res : null;
}

/** A line or two above a slot's edit form: focus time already on it, and where it was before. Nothing when there is none. */
export function SlotHistory({ slotId, version }: { slotId: string; version: string }) {
  const res = useLoaded(true, `${slotId}|${version}`, () => loadSlotHistory(slotId));
  if (!res?.ok || !res.lines.length) return null;
  return (
    <p className="st-slot-history">
      <Icon name="later" size={14} />
      <span>{res.lines.join(" \u00b7 ")}</span>
    </p>
  );
}

/** One thing that happened. A slot that was stopped, resumed or paused has its steps on a wire under it. */
function Entry({ entry: e }: { entry: StoryEntry }) {
  return (
    <li className={`st-log-entry is-${e.kind}${e.state ? ` is-${e.state}` : ""}${e.steps.length ? " is-wired" : ""}`}>
      <div className="st-log-row">
        <span className="st-log-time">{e.time}</span>
        <span className="st-log-icon" aria-hidden="true">
          <Icon name={e.state === "done" ? "check" : ICON[e.kind]} size={14} />
        </span>
        <div className="st-log-text">
          <span className="st-log-title">{e.title}</span>
          {(e.state || e.detail) && <span className="st-log-detail">{e.state ? STATE[e.state] : e.detail}</span>}
        </div>
        {e.amount && <span className="st-log-amount">{e.amount}</span>}
      </div>
      {e.steps.length > 0 && (
        <ol className="st-log-steps">
          {e.steps.map((s, i) => (
            <li key={s.id} className={`st-log-row is-${s.kind}${s.gap ? " is-after-gap" : ""}`}>
              <span className="st-log-time">{i > 0 && s.time}</span>
              <span className="st-log-dot" aria-hidden="true">
                {s.kind === "break" && <Icon name="coffee" size={12} />}
              </span>
              <span className="st-log-label">{s.label}</span>
              <span className="st-log-amount">{s.amount ?? "Now"}</span>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

/** One day from first to last: focus, breaks and changes to the plan. */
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
  const res = useLoaded(open, `${day}|${version}`, () => loadDayHistory(day));
  const n = daysBetween(today, day);
  const label = n === 0 ? "today" : n === -1 ? "yesterday" : relativeDay(day, today);

  return (
    <Modal open={open} title="Schedule history" description={n > 0 ? `What changed in the plan for ${label.replace(/^on /, "")}.` : `Your focus, breaks and plan changes ${label}.`} size="md" onClose={onClose}>
      {!res ? (
        <p className="st-history-empty" role="status">
          Loading history&hellip;
        </p>
      ) : !res.ok ? (
        <p className="st-plan-error" role="alert">
          {res.error}
        </p>
      ) : res.entries.length ? (
        <ol className="st-log">
          {res.entries.map((e) => (
            <Entry key={e.id} entry={e} />
          ))}
        </ol>
      ) : (
        <EmptyState
          compact
          icon="clock"
          title={n > 0 ? "No changes yet" : n < 0 ? "Nothing happened on this day" : "Nothing yet today"}
          body={n > 0 ? "Slots you add, move or remove for this day show up here." : n < 0 ? undefined : "Start a slot or change the plan, and it is noted here."}
        />
      )}
    </Modal>
  );
}
