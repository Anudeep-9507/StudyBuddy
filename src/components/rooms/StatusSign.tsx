import { cx } from "@/lib/cx";
import { SEAT_LABEL, type SeatStatus } from "@/lib/rooms/seats";
import "./status-sign.css";

/** The light on a tile: warm while they focus, cool on a break, off otherwise. Goes with `sg-wash` on the tile. */
export const washOf = (status: SeatStatus | null) => cx("sg-wash", status && `sg-${status}`);

/** A small moving picture at someone's avatar that says what they are doing. The tile says it in words as well. */
export function StatusSign({ status }: { status: SeatStatus | null }) {
  if (!status) return null;
  return (
    <>
      {status === "focus" && (
        // A quiet pulse, and a few sparks rising in the lamp light.
        <span className="sg-alive" aria-hidden="true">
          <i className="sg-pulse" />
          <i className="sg-pulse" />
          <i className="sg-spark" />
          <i className="sg-spark" />
          <i className="sg-spark" />
        </span>
      )}
      {/* The key makes a new status pop in. */}
      <span key={status} className={`sg sg-${status}`} title={SEAT_LABEL[status]} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
          {PICTURE[status]}
        </svg>
      </span>
    </>
  );
}

const MOON = <path className="sg-fill" d="M16.5 14.5A6.5 6.5 0 0 1 9 6a6.5 6.5 0 1 0 7.5 8.5Z" />;

const PICTURE: Record<SeatStatus, React.ReactNode> = {
  // An open book whose page keeps turning.
  focus: (
    <>
      <path d="M12 8C10 6.2 7 6 4 6.6v10.6c3-.6 6-.4 8 1.4" />
      <path d="M12 8c2-1.8 5-2 8-1.4v10.6c-3-.6-6-.4-8 1.4" />
      <path d="M12 8v10.6" />
      <path className="sg-page" d="M12 8c2-1.8 5-2 8-1.4v10.6c-3-.6-6-.4-8 1.4Z" />
    </>
  ),
  // A cup, still hot.
  break: (
    <>
      <path className="sg-fill" d="M5 11h11v4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4Z" />
      <path d="M16 12h1.5a2 2 0 0 1 0 4H16" />
      <path className="sg-steam" d="M8.5 8c-1-1.3 1-2.2 0-3.5" />
      <path className="sg-steam is-late" d="M12.5 8c-1-1.3 1-2.2 0-3.5" />
    </>
  ),
  // The book is closed.
  here: (
    <>
      <path d="M7.5 5H18v14H7.5A1.5 1.5 0 0 1 6 17.5v-11A1.5 1.5 0 0 1 7.5 5Z" />
      <path d="M6 16.5h12" />
    </>
  ),
  paused: (
    <>
      <path d="M9 7v10" />
      <path d="M15 7v10" />
    </>
  ),
  away: (
    <>
      {MOON}
      <path className="sg-zed" d="M15 5h4l-4 4h4" />
    </>
  ),
  offline: MOON,
};
