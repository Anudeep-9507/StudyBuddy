import type { AgendaItemProps, AgendaKind, AgendaStatus } from "@/components/ui/AgendaItem";
import type { DayStatus } from "@/components/ui/DayHeader";
import { formatMinutes } from "@/lib/format";
import { addDays, localDate, localMinutes, longDate, shortTime, timeToMinutes, type ISODate } from "./dates";

/** A plan item for today with its subject and topic names, as the Today loader reads it. */
export interface PlanItem {
  id: string;
  kind: AgendaKind;
  title: string;
  note?: string | null;
  startTime?: string | null;
  durationMinutes?: number | null;
  status: "planned" | "done" | "skipped";
  subjectId?: string | null;
  subject?: string | null;
  topicId?: string | null;
  topic?: string | null;
  position?: number;
}

export interface SessionSummary {
  focusSeconds: number;
  ended: boolean;
  planItemId?: string | null;
}

export interface DayProgress {
  day: ISODate;
  focusMinutes: number;
  goalMinutes: number;
}

export interface DaySummary {
  date: string;
  greeting: string;
  goalMinutes: number;
  doneMinutes: number;
  status: DayStatus;
  streak: number;
}

export interface AgendaEntry extends AgendaItemProps {
  id: string;
  planItem: PlanItem;
}

/** The study day used to judge pace: 08:00 to 22:00 local time. */
const DAY_START = 8 * 60;
const DAY_END = 22 * 60;
/** How far behind the steady pace counts as "Behind plan". */
const BEHIND_SLACK = 30;

export function greetingFor(minutesOfDay: number, name: string): string {
  const part = minutesOfDay < 12 * 60 ? "morning" : minutesOfDay < 17 * 60 ? "afternoon" : "evening";
  const first = name.trim().split(/\s+/)[0];
  return first ? `Good ${part}, ${first}.` : `Good ${part}.`;
}

export function dayStatus(doneMinutes: number, goalMinutes: number, minutesOfDay: number): DayStatus {
  if (goalMinutes <= 0 || doneMinutes >= goalMinutes) return "done";
  if (doneMinutes <= 0) return "not-started";
  const share = Math.min(1, Math.max(0, (minutesOfDay - DAY_START) / (DAY_END - DAY_START)));
  return doneMinutes < goalMinutes * share - BEHIND_SLACK ? "behind" : "on-track";
}

/**
 * Consecutive days on which the daily goal was met, ending today if today's goal is already met, otherwise
 * ending yesterday (so the streak doesn't read as broken while today is still in progress).
 */
export function streakLength(days: readonly DayProgress[], today: ISODate): number {
  const met = new Set(days.filter((d) => d.goalMinutes > 0 && d.focusMinutes >= d.goalMinutes).map((d) => d.day));
  let day = met.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (met.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}

export function buildDaySummary(input: {
  now: Date;
  timeZone: string;
  name: string;
  goalMinutes: number;
  sessions: readonly SessionSummary[];
  history: readonly DayProgress[];
}): DaySummary {
  const today = localDate(input.now, input.timeZone);
  const minutes = localMinutes(input.now, input.timeZone);
  const doneMinutes = Math.floor(input.sessions.reduce((s, x) => s + x.focusSeconds, 0) / 60);
  const history = input.history.filter((d) => d.day !== today);
  history.push({ day: today, focusMinutes: doneMinutes, goalMinutes: input.goalMinutes });
  return {
    date: longDate(today),
    greeting: greetingFor(minutes, input.name),
    goalMinutes: input.goalMinutes,
    doneMinutes,
    status: dayStatus(doneMinutes, input.goalMinutes, minutes),
    streak: streakLength(history, today),
  };
}

function sortItems(a: PlanItem, b: PlanItem): number {
  const ta = a.startTime ? timeToMinutes(a.startTime) : Number.POSITIVE_INFINITY;
  const tb = b.startTime ? timeToMinutes(b.startTime) : Number.POSITIVE_INFINITY;
  return ta - tb || (a.position ?? 0) - (b.position ?? 0);
}

/**
 * Today's plan as timeline blocks. The block the running session belongs to is `now`; the first other planned
 * block is `next` (the only one with a primary Start); finished blocks stay in place.
 */
export function buildAgenda(items: readonly PlanItem[], runningPlanItemId?: string | null): AgendaEntry[] {
  let nextGiven = false;
  return [...items].sort(sortItems).map((item) => {
    let status: AgendaStatus;
    let note: string | undefined = item.note ?? undefined;
    if (item.status === "done") {
      status = "done";
    } else if (item.status === "skipped") {
      status = "skipped";
      note = item.note || "Skipped";
    } else if (item.id === runningPlanItemId) {
      status = "now";
      note = undefined;
    } else if (!nextGiven) {
      status = "next";
      nextGiven = true;
    } else {
      status = "planned";
    }
    return {
      id: item.id,
      planItem: item,
      time: item.startTime ? shortTime(item.startTime) : "",
      kind: item.kind,
      subject: item.subject ?? undefined,
      duration: item.durationMinutes ? formatMinutes(item.durationMinutes) : undefined,
      title: item.title,
      status,
      note,
    };
  });
}
