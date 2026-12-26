import type { AimKind } from "@/lib/study-loop/exam";

/** A noun in the words the screens need: "topic" / "topics", capitalised with `cap`. */
export interface Noun {
  one: string;
  many: string;
  /** "a" or "an", for "Add a topic". */
  a: string;
}

/**
 * What the app calls its parts, in the words of what someone is working towards. Exams and school keep the study
 * words (Syllabus, subject, chapter, topic, revision); a skill, a project, a habit or anything else gets its own.
 */
export interface AimWords {
  /** The Syllabus page. */
  plan: string;
  /** "What will you study?": the verb for a slot's work. */
  doing: string;
  /** A topic's first and last states: "To Study" / "Mastered". */
  todo: string;
  done: string;
  /** A first subject to show in a placeholder. */
  example: string;
  subject: Noun;
  chapter: Noun;
  topic: Noun;
  /** The Revision page and its rounds: "Revision 2 of 5", "revise", "revised". */
  review: { page: string; one: string; many: string; verb: string; done: string };
}

const noun = (one: string, many = `${one}s`, a = /^[aeiou]/i.test(one) ? "an" : "a"): Noun => ({ one, many, a });

const STUDY: AimWords = {
  plan: "Syllabus",
  todo: "To Study",
  done: "Mastered",
  doing: "study",
  example: "Biochemistry",
  subject: noun("subject"),
  chapter: noun("chapter"),
  topic: noun("topic"),
  review: { page: "Revision", one: "revision", many: "revisions", verb: "revise", done: "revised" },
};
const REVIEW = { page: "Review", one: "review", many: "reviews", verb: "review", done: "reviewed" };

export const AIM_APP_WORDS: Record<AimKind, AimWords> = {
  exam: STUDY,
  school: STUDY,
  skill: {
    plan: "Learning plan",
    todo: "To Learn",
    done: "Learned",
    doing: "practise",
    example: "Grammar",
    subject: noun("area"),
    chapter: noun("module"),
    topic: noun("lesson"),
    review: { page: "Practice", one: "practice round", many: "practice rounds", verb: "practise", done: "practised" },
  },
  work: { plan: "Project plan", todo: "To Do", done: "Done", doing: "work on", example: "Design", subject: noun("part"), chapter: noun("milestone"), topic: noun("task"), review: REVIEW },
  habit: { plan: "Habit plan", todo: "To Do", done: "Done", doing: "do", example: "Reading", subject: noun("activity", "activities"), chapter: noun("stage"), topic: noun("step"), review: REVIEW },
  other: { plan: "Plan", todo: "To Do", done: "Done", doing: "work on", example: "Research", subject: noun("area"), chapter: noun("part"), topic: noun("step"), review: REVIEW },
};

/** No aim yet (older accounts) reads as studying. */
export const aimWords = (aim: AimKind | null | undefined): AimWords => AIM_APP_WORDS[aim ?? "exam"];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "3 topics", "1 activity". */
export const count = (n: number, w: Noun) => `${n} ${n === 1 ? w.one : w.many}`;
