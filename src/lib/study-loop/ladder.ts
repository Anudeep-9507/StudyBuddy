import { addDays, daysBetween, type ISODate } from "./dates";

/**
 * Spaced revision ladder. These helpers mirror the Postgres functions in
 * supabase/migrations/20261219190822_study_loop.sql (complete_topic, complete_revision), which are the source of
 * truth; the app uses these for optimistic updates and Toast copy.
 */
export const DEFAULT_LADDER: readonly number[] = [1, 3, 7, 21];

export type RevisionOutcome = "got_it" | "shaky";

export interface Round {
  round: number;
  dueOn: ISODate;
  completed: boolean;
}

/** Rounds scheduled when a topic is marked done on `today`. */
export function scheduleRounds(today: ISODate, ladder: readonly number[] = DEFAULT_LADDER): Round[] {
  return ladder.map((offset, i) => ({ round: i + 1, dueOn: addDays(today, offset), completed: false }));
}

/**
 * Rounds after `round` is revised on `today`. Got it keeps the planned gap to the next round, counted from today;
 * Shaky moves the next round to tomorrow. Later open rounds shift by the same number of days.
 */
export function redateAfterRevision(
  rounds: readonly Round[],
  round: number,
  outcome: RevisionOutcome,
  today: ISODate,
): Round[] {
  const current = rounds.find((r) => r.round === round);
  if (!current || current.completed) return rounds.map((r) => ({ ...r }));
  const next = rounds.find((r) => r.round === round + 1);
  let shift = 0;
  if (next && !next.completed) {
    const gap = outcome === "shaky" ? 1 : Math.max(daysBetween(current.dueOn, next.dueOn), 1);
    shift = daysBetween(next.dueOn, addDays(today, gap));
  }
  return rounds.map((r) => {
    if (r.round === round) return { ...r, completed: true };
    if (r.round > round && !r.completed && shift) return { ...r, dueOn: addDays(r.dueOn, shift) };
    return { ...r };
  });
}

/** "Revision 2 of 5". */
export function roundLabel(round: number, total: number): string {
  return `Revision ${round} of ${total}`;
}
