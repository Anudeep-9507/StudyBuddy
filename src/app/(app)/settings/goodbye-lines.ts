import { count, type AimWords } from "@/lib/aim-words";
import type { IconName } from "@/components/ui";
import { daysBetween, type ISODate } from "@/lib/study-loop/dates";
import type { Exam } from "@/lib/study-loop/exam";
import type { Streak } from "@/lib/study-loop/streak";

/** What the student and Buddy have done and still want to do. Read when Settings opens. */
export interface Together {
  today: ISODate;
  /** What they are working towards, when they named it. */
  exam: Exam | null;
  /** Topics studied. */
  mastered: number;
}

export interface GoodbyeWords {
  /** What Buddy calls them. Empty when there is no name to use. */
  name: string;
  title: string;
  plea: string;
  /** What he says while he cries. */
  sob: string;
  /** What they have done so far, each with an icon. Empty for someone new. */
  done: { icon: IconName; text: string }[];
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Why he wants them to stay: their own goal, or the start they have made. */
function plea({ exam, today, mastered }: Together, streak: Pick<Streak, "totalDays"> | null): string {
  if (exam) {
    const left = exam.date ? daysBetween(today, exam.date) : null;
    if (left === 0) return `${exam.name} is today. Go and show them what you know. I\u2019ll be right here after.`;
    if (left !== null && left > 0) return `${exam.name} is only ${days(left)} away. Let me sit beside you until then.`;
    if (left === null) return `\u201c${exam.name}\u201d is still our goal. Let\u2019s finish it together.`;
  }
  if (streak?.totalDays || mastered) return "You\u2019ve already come this far, and your goal is still out there. Let\u2019s reach it together.";
  return "We\u2019ve only just met. Give us one study session together before you decide?";
}

/** Everything he says, from real numbers only. Anything there is none of is left out. */
export function goodbyeWords(displayName: string, words: AimWords, together: Together, streak: Pick<Streak, "streak" | "totalDays"> | null): GoodbyeWords {
  const name = displayName.trim().split(/\s+/)[0] ?? "";
  const run = streak?.streak ?? 0;
  const total = streak?.totalDays ?? 0;
  const { mastered } = together;
  const done: GoodbyeWords["done"] = [];
  if (run > 0) done.push({ icon: "flame", text: `${run} day streak` });
  if (total > run) done.push({ icon: "calendar", text: `${days(total)} studied` });
  if (mastered > 0) done.push({ icon: "circle-check", text: `${count(mastered, words.topic)} ${words.done.toLowerCase()}` });
  return {
    name,
    title: name ? `${name}, please don\u2019t go` : "Please don\u2019t go",
    plea: plea(together, streak),
    sob: run > 1 ? `But our ${run} day streak\u2026` : total > 1 ? `We studied ${total} days together\u2026` : mastered > 0 ? "We were doing so well\u2026" : "But we only just met\u2026",
    done,
  };
}

/** The name on his sign: only one that fits. */
export const signName = (name: string) => (name.length <= 12 ? name : "");
