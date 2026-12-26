/* Buddy's lines while focus is on and the student is on a screen other than Today (see useAwayFocus). */
/**
 * Focus is on but the student is on another screen (Syllabus, Revision, Calendar, Rooms, Settings). Buddy stays
 * strict there and says so, with the real minutes. `m` is minutes left in the block or break; null for a stopwatch.
 */
const left = (m: number | null) => (m == null ? "" : m <= 1 ? " Under a minute left." : ` ${m} min left.`);
export const AWAY_LINES = {
  /** Arriving on a screen while a focus block runs. */
  arriveFocus: (m: number | null, topic: string | null) => [
    `Focus is still on${topic ? ` for ${topic}` : ""}.${left(m)} Quick look, then back to Today.`,
    `The timer\u2019s running on Today.${left(m)} Make this quick.`,
    `Wandered off mid-focus? I\u2019m watching.${left(m)}`,
  ],
  /** Every few minutes while they stay away during focus. */
  nudge: (m: number | null) => [
    `Still here? The timer isn\u2019t paused.${left(m)}`,
    `This isn\u2019t the timer page.${left(m)}`,
    `Wrap this up and head back to Today.${left(m)}`,
    `Your focus slot misses you.${left(m)}`,
  ],
  /** Arriving during a break. */
  arriveBreak: (m: number | null) => [
    `On a break.${left(m)} Stretch, sip water, rest your eyes.`,
    `Break time. Planning is fine, cramming is not.${left(m)}`,
  ],
  /** A focus block ended while they were away. */
  breakStarts: (m: number | null) => [
    `Focus slot done! Break time.${left(m)}`,
    `Nice slot. Take your break.${left(m)}`,
  ],
  /** A planned break ended while away: the next focus block is running already. */
  focusResumes: (m: number | null) => [
    `Break\u2019s over. Focus is back on.${left(m)} Back to Today.`,
    `Next slot started.${left(m)} Eyes on the work.`,
  ],
  /** A taken break ran out: the timer waits for Resume on Today. */
  breakOver: () => ["Break\u2019s over. Press Resume focus when you\u2019re ready.", "Time\u2019s up on the break. Focus mode is waiting for you."],
  /** A break slot ran out: the next slot starts from Today. */
  breakSlotOver: () => ["Break\u2019s over. Your schedule is waiting on Today.", "Rested? Pop over to Today when you\u2019re ready to go on."],
  /** The whole plan ran out while away. */
  done: () => ["That\u2019s the whole session! Open Today to log it.", "Session complete. Pop over to Today to save it."],
};
