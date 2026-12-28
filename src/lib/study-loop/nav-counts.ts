import type { ISODate } from "./dates";
import type { NoticeData } from "./notices";

/** The numbers on the tabs (TabCount.tsx). Each thing counts on one tab only, the one where it is dealt with. */
export interface NavCounts {
  /** Slots of today still to start. */
  slots: number;
  /** Topics in progress. */
  started: number;
  /** Topics whose next revision is due today. */
  due: number;
  /** Revision rounds from earlier days, as the Calendar counts them. */
  overdue: number;
  /** Friend requests to answer. */
  requests: number;
}

/** `rounds` are the open revision rounds due by today, `started` the number of topics in progress. */
export function navCounts(notices: Pick<NoticeData, "slots" | "session" | "friendRequests">, rounds: readonly { topicId: string; dueOn: ISODate }[], started: number, today: ISODate): NavCounts {
  const late = rounds.filter((r) => r.dueOn < today);
  // A topic that missed a round is overdue, also when another round is due today.
  const behind = new Set(late.map((r) => r.topicId));
  return {
    // The slot that is running has started, and a break is no work left.
    slots: notices.slots.filter((s) => s.date === today && !s.isBreak && s.id !== notices.session?.planItemId).length,
    started,
    due: new Set(rounds.filter((r) => r.dueOn === today && !behind.has(r.topicId)).map((r) => r.topicId)).size,
    overdue: late.length,
    requests: notices.friendRequests.length,
  };
}
