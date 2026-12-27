import { count, type AimWords } from "@/lib/aim-words";
import type { Analysis, AnalysisView, Bar, Share } from "@/lib/study-loop/analysis";
import type { ISODate } from "@/lib/study-loop/dates";
import type { GoalDay } from "@/lib/study-loop/goal-day";

/** What goes on the picture a student shares: only numbers from the app, and no name on it. */
export interface ShareCard {
  title: string;
  when: string;
  minutes: number;
  /** A day's focus as a share of its goal, up to 1. Null when it isn't one day. */
  goal: number | null;
  bars: Pick<Bar, "label" | "minutes" | "met">[];
  facts: string[];
  /** Left off unless the student asks for them. */
  subjects: Share[];
}

const TITLE: Record<AnalysisView, string> = { day: "My focus day", week: "My focus week", month: "My focus month", year: "My focus year" };

const say = (d: ISODate, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });

/** In full, since a picture is looked at later too: "21 to 27 Dec 2026". */
export function cardDates(view: AnalysisView, from: ISODate, to: ISODate): string {
  if (view === "year") return from.slice(0, 4);
  if (view === "month") return say(from, { month: "long", year: "numeric" });
  const end = say(to, { day: "numeric", month: "short", year: "numeric" });
  if (view === "day") return end;
  const start = say(from, from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } : from.slice(0, 4) === to.slice(0, 4) ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return `${start} to ${end}`;
}

const reached = (done: number, goal: number) => (goal > 0 ? Math.min(1, done / goal) : null);

export function cardOfAnalysis(a: Analysis): ShareCard {
  const w = a.words;
  const day = a.view === "day";
  const goal = day ? reached(a.totalMinutes, a.goalMinutes) : null;
  return {
    title: TITLE[a.view],
    when: cardDates(a.view, a.period.from, a.period.to),
    minutes: a.totalMinutes,
    goal,
    bars: day ? [] : a.bars.map(({ label, minutes, met }) => ({ label, minutes, met })),
    facts: facts({ goalDays: day ? 0 : a.goalDays, goalMet: goal === 1, topics: a.topicsDone, reviews: a.revisionsDone, w }),
    subjects: a.subjects,
  };
}

/** The day in Buddy's snapshot. */
export function cardOfDay(d: GoalDay): ShareCard {
  const goal = reached(d.doneMinutes, d.goalMinutes);
  return {
    title: TITLE.day,
    when: cardDates("day", d.day, d.day),
    minutes: d.doneMinutes,
    goal,
    bars: [],
    facts: [...(goal === 1 ? ["Daily goal reached"] : []), ...(d.slotsDone ? [`${d.slotsDone} ${d.slotsDone === 1 ? "slot" : "slots"} done`] : [])],
    subjects: d.subjects,
  };
}

function facts({ goalDays, goalMet, topics, reviews, w }: { goalDays: number; goalMet: boolean; topics: number; reviews: number; w: AimWords }): string[] {
  return [
    ...(goalMet ? ["Daily goal reached"] : []),
    ...(goalDays ? [`Goal reached on ${goalDays} ${goalDays === 1 ? "day" : "days"}`] : []),
    ...(topics ? [`${count(topics, w.topic)} finished`] : []),
    ...(reviews ? [`${reviews} ${reviews === 1 ? w.review.one : w.review.many} done`] : []),
  ];
}
