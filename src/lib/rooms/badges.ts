import type { IconName } from "@/components/ui";

/** What a badge id from the database stands for (private.room_badges() in the lively_rooms migration has the same steps). */
const KINDS = {
  streak: { icon: "flame", steps: [3, 7, 30, 100], name: (n: number) => `${n}-day streak`, left: (n: number) => `${n} more ${n === 1 ? "day" : "days"} in a row` },
  hours: { icon: "clock", steps: [10, 50, 100, 500], name: (n: number) => `${n} hours studied`, left: (n: number) => `${n} more ${n === 1 ? "hour" : "hours"}` },
  sprint: { icon: "flag", steps: [1, 10, 50], name: (n: number) => (n === 1 ? "First sprint" : `${n} sprints finished`), left: (n: number) => `${n} more ${n === 1 ? "sprint" : "sprints"}` },
} as const satisfies Record<string, { icon: IconName; steps: readonly number[]; name: (n: number) => string; left: (n: number) => string }>;

export interface Badge {
  id: string;
  icon: IconName;
  name: string;
}

export function readBadge(id: string): Badge | null {
  const [kind, step] = id.split("-");
  if (!(kind in KINDS)) return null;
  const { icon, name } = KINDS[kind as keyof typeof KINDS];
  return { id, icon, name: name(Number(step)) };
}

export interface NextBadge extends Badge {
  /** 0 to 100. */
  progress: number;
  /** What is missing: "3 more hours". */
  left: string;
}

/** The badge that is closest, or null when all are earned. */
export function nextBadge(mine: { streak: number; hours: number; sprints: number }): NextBadge | null {
  const have = { streak: mine.streak, hours: mine.hours, sprint: mine.sprints };
  const open = (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((kind) => {
    const { icon, steps, name, left } = KINDS[kind];
    const step = (steps as readonly number[]).find((s) => s > have[kind]);
    return step === undefined ? [] : [{ id: `${kind}-${step}`, icon, name: name(step), left: left(step - have[kind]), progress: (have[kind] / step) * 100 }];
  });
  return open.sort((a, b) => b.progress - a.progress)[0] ?? null;
}
