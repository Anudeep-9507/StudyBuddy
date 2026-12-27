"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatMinutes } from "@/lib/format";
import { formatTotal, greeting, hoursLabel, milestone, togetherSeconds } from "@/lib/rooms/lively";
import type { StudyRoom } from "@/lib/rooms/types";

const CHEER_MS = 6000;

/** What the room has done together today. It counts up with everyone who is focusing, and marks 1, 2, 5, 10... hours. */
export function Together({ room, real, viewerId, focusing, now }: { room: StudyRoom; /** The room without simulated people, when it has some. */ real: StudyRoom | null; viewerId: string; focusing: ReadonlySet<string>; now: number | null }) {
  const total = now === null ? (room.today ?? 0) : togetherSeconds(room, focusing.size, now);
  const mark = milestone(total);
  const passed = useMark(room.id, mark.reached);
  const left = Math.ceil((mark.next * 3600 - total) / 60 / Math.max(1, focusing.size));
  return (
    <section className={cx("rm-together", passed !== null && "is-passed")} aria-label="Together today">
      <div className="rm-together-main">
        <p className="rm-together-total" role="timer" aria-live="off">
          {formatTotal(Math.floor(total))}
        </p>
        <p className="rm-together-label">{room.members.length > 1 || total > 0 ? "studied together here today" : "studied here so far today"}</p>
      </div>
      <div className="rm-together-goal">
        <div className="rm-row">
          <span className="rm-together-next" role="status">
            {passed !== null ? (
              <>
                <Icon name="trophy" size={16} /> {hoursLabel(passed)} together.{!real && " That was all of you."}
              </>
            ) : (
              <>
                <Icon name="flag" size={16} /> Next: {hoursLabel(mark.next)}
              </>
            )}
          </span>
          <span className="rm-meta">{focusing.size === 0 ? "Nobody is focusing" : `${focusing.size} focusing \u00b7 ${formatMinutes(left)} to go`}</span>
        </div>
        <div className="rm-together-track" role="progressbar" aria-label={`Progress to ${hoursLabel(mark.next)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(mark.progress)}>
          <div style={{ width: `${mark.progress}%` }} />
        </div>
        <p className="rm-together-line">{!real ? greeting(room, viewerId, focusing) : real.members.length > 1 ? greeting(real, viewerId, focusing) : "The others here are demo people for now."}</p>
      </div>
    </section>
  );
}

/** The mark the room just passed, for a few seconds. Only while watching: arriving later is no moment. */
function useMark(roomId: string, reached: number): number | null {
  const last = useRef({ roomId, reached });
  const [passed, setPassed] = useState<number | null>(null);
  useEffect(() => {
    const before = last.current;
    last.current = { roomId, reached };
    if (before.roomId !== roomId || reached <= before.reached || reached === 0) return;
    const show = window.setTimeout(() => setPassed(reached), 0);
    const hide = window.setTimeout(() => setPassed(null), CHEER_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [roomId, reached]);
  return passed;
}
