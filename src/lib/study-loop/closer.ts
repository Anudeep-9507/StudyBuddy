import { daysBetween, type ISODate } from "./dates";
import { AIM_WORDS, examDay, type AimKind, type Exam } from "./exam";
import type { Streak, StreakDay } from "./streak";
import { currentGoal } from "./streak-goal";

/**
 * The second half of a day gained: how it brought the student closer to what they work towards. Their exam or goal
 * when they set one, otherwise their streak goal. Every number is their own.
 */

/** What the student works towards, and the study before today that went into it. */
export interface AimProgress {
  /** Null when they named nothing, or its day has passed. */
  exam: Exam | null;
  /** The day `before` stops at, without it. */
  today: ISODate;
  /** Study since the day they started on it, or since the beginning without one. */
  before: { days: number; seconds: number };
}

export interface Closer {
  kind: AimKind | "streak";
  /** What is written at the flag. */
  target: string;
  title: string;
  text: string;
  /** Days still to go, or null for a goal without a date. */
  left: number | null;
  /** Buddy, once he is up the step. */
  say: string;
  /** Study in it so far, today included. */
  days: number | null;
  minutes: number | null;
  /** The minutes of the day itself. */
  gained: number;
}

const LINES: Record<AimKind | "streak", string[]> = {
  exam: ["I can see the flag from here!", "Future you says thank you.", "That exam should be nervous.", "One page at a time. Look at us!", "You did the hard part: today."],
  school: ["Look how high we are!", "Your teachers won\u2019t believe it.", "One page at a time. Look at us!", "You did the hard part: today."],
  skill: ["You\u2019re better than yesterday!", "Look how high we are!", "That\u2019s how people get good.", "You did the hard part: today."],
  work: ["Look how high we are!", "It\u2019s getting real!", "That\u2019s how big things get built.", "You did the hard part: today."],
  habit: ["That\u2019s just who you are now.", "Look how high we are!", "Nobody can take today back.", "You did the hard part: today."],
  other: ["Look how high we are!", "One step at a time. Look at us!", "That\u2019s how big goals happen.", "You did the hard part: today."],
  streak: ["I can see the flag from here!", "Look how high we are!", "One step at a time. Look at us!", "You did the hard part: today."],
};
const CLOSE = ["So close! You\u2019ve done the work.", "Nearly there. I\u2019m so proud.", "Almost at the top. Breathe."];
/** A longer name is only written at the flag. */
const TITLE_NAME = 28;
/** From this many days on, he talks about how near it is. */
const CLOSE_DAYS = 7;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** How the day `gained` counts, or null when there is nothing to come closer to. */
export function closerTo(s: Streak, gained: StreakDay, aim: AimProgress | null): Closer | null {
  const pick = (lines: string[]) => lines[s.totalDays % lines.length];
  // Today isn't in what was loaded with the page, however long ago that was.
  const own = aim && gained.day >= aim.today;
  const days = aim && aim.before.days + (own ? 1 : 0);
  const minutes = aim && Math.floor(aim.before.seconds / 60) + (own ? gained.minutes : 0);
  const so = { days, minutes, gained: gained.minutes };

  const exam = aim?.exam;
  if (exam && (!exam.date || exam.date >= gained.day)) {
    const { kind, name } = exam;
    const isExam = kind === "exam";
    // An exam is a name; anything else is often a sentence of its own ("Hold a chat in Spanish").
    const called = name.length > TITLE_NAME ? `your ${AIM_WORDS[kind].noun}` : isExam ? name : `\u201c${name}\u201d`;
    const base = { kind, target: name, ...so };
    if (!exam.date)
      return kind === "habit"
        ? { ...base, title: "You kept it going today", text: `${name}: that\u2019s one more day of it done.`, left: null, say: pick(LINES.habit) }
        : { ...base, title: `One step closer to ${called}`, text: `Today\u2019s ${gained.minutes} min moved you up.`, left: null, say: pick(LINES[kind]) };
    const left = daysBetween(gained.day, exam.date);
    if (left === 0)
      return {
        ...base,
        title: isExam ? `Today is ${called === name ? name : "the day"}` : "You made it to the top",
        text: isExam ? "Every day you studied goes in there with you." : "This is the day you set for it, and you showed up.",
        left,
        say: isExam ? "It\u2019s your day. Go get it!" : "We\u2019re at the top! Look!",
      };
    return {
      ...base,
      title: kind === "habit" ? "You kept it going today" : `One day closer to ${called}`,
      text: left === 1 ? (isExam ? "It\u2019s tomorrow. You\u2019ve put in the work." : "One day to go. You\u2019ve put in the work.") : `${kind === "habit" ? `${name}, until` : isExam ? "The big day is" : "You\u2019ll be there on"} ${examDay(exam.date, gained.day)}.`,
      left,
      say: pick(left <= CLOSE_DAYS ? CLOSE : LINES[kind]),
    };
  }

  const goal = currentGoal(s);
  const left = goal ? goal.days - s.streak : 0;
  if (!goal || left <= 0) return null;
  return {
    kind: "streak",
    target: `${goal.days} day streak`,
    title: `One day closer to your ${goal.days} day goal`,
    text: `${plural(left, "more day")} and the flag is yours.`,
    left,
    say: pick(left <= 2 ? CLOSE : LINES.streak),
    ...so,
  };
}
