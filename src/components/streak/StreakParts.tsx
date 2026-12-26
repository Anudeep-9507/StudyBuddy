import { Icon, type IconName } from "@/components/ui/Icon";
import { StreakFlame } from "@/components/shell/StreakFlame";
import { weekdayShort } from "@/lib/study-loop/dates";
import { MAX_FREEZES, type Streak, type StreakDay } from "@/lib/study-loop/streak";
import "./streak.css";

const DAY_ICON: Record<StreakDay["status"], IconName | null> = { completed: "check", frozen: "snowflake", missed: "x", open: "flame", none: null };
const DAY_WORD: Record<StreakDay["status"], string> = {
  completed: "done",
  frozen: "missed, covered by a freeze",
  missed: "missed",
  open: "not done yet",
  none: "no streak",
};

/** The last seven days, today last. */
export function StreakWeek({ streak }: { streak: Pick<Streak, "days" | "today"> }) {
  return (
    <ol className="sb-streak-week">
      {streak.days.map((d) => {
        const icon = DAY_ICON[d.status];
        return (
          <li key={d.day} className={`is-${d.status}`}>
            <span aria-hidden="true">{weekdayShort(d.day)}</span>
            {/* Keyed by status, so a day that has just been completed pops in. */}
            <i key={d.status} aria-hidden="true">
              {icon && <Icon name={icon} size={16} />}
            </i>
            <span className="sr-only">
              {d.day === streak.today ? "Today" : weekdayShort(d.day)}: {DAY_WORD[d.status]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The three places for a freeze, filled for each one held. */
export function FreezeSlots({ held }: { held: number }) {
  return (
    <span className="sb-streak-slots" aria-hidden="true">
      {Array.from({ length: MAX_FREEZES }, (_, i) => (
        <i key={`${i}-${i < held}`} className={i < held ? "is-full" : undefined}>
          <Icon name="snowflake" size={18} />
        </i>
      ))}
    </span>
  );
}

/**
 * The big flame and what happens to it: out, low in the rain, lit by a day's study, shut in ice by a freeze, the ice cracking, and
 * free again. Decoration: the words beside it say the same.
 */
export type FlameState = "out" | "low" | "lit" | "iced" | "cracking" | "freed";

export function BigFlame({ state, size = 96 }: { state: FlameState; size?: number }) {
  return (
    <span className={`sk-flame is-${state}`} style={{ width: size, height: size }} aria-hidden="true">
      <StreakFlame size={size} out={state === "out"} />
      {(state === "iced" || state === "cracking") && (
        <svg className="sk-ice" viewBox="0 0 100 100">
          <rect className="sk-ice-block" x="4" y="4" width="92" height="92" rx="18" />
          <path className="sk-ice-shine" d="M16 34 L34 16 M16 52 L52 16" />
          {state === "cracking" && <path className="sk-ice-crack" d="M58 5 L50 26 L64 38 L46 58 L60 72 L52 95 M64 38 L84 46 M46 58 L22 66" />}
        </svg>
      )}
      {(state === "freed" || state === "lit") && (
        <span className="sk-bits">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} style={{ "--a": `${i * 36 + 12}deg` } as React.CSSProperties} />
          ))}
        </span>
      )}
    </span>
  );
}
