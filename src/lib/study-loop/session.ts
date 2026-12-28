import type { SharedFocus } from "./focus-store";
import type { PlannedSegment, Technique, TimerSession } from "./timer";

/** The study_sessions columns the timer needs, as they come from the database. */
export interface SessionRow {
  id: string;
  technique: string;
  segments: unknown;
  started_at: string;
  paused_ms: number;
  paused_at: string | null;
  ended_at: string | null;
}

/** What a session is about: its topic, or else the name of its slot. */
export const sessionAbout = (s: Pick<OpenSession, "topic" | "title">): string | null => s.topic ?? s.title;

/** An open session as Today passes it to the browser. */
export interface OpenSession {
  id: string;
  timer: TimerSession;
  subjectId: string | null;
  subject: string | null;
  topicId: string | null;
  topic: string | null;
  /** The name of the slot it runs. */
  title: string | null;
  planItemId: string | null;
  revisionId: string | null;
  /** Its slot is mandatory and not done yet, so only the full time marks it done. */
  mandatory: boolean;
}

/** What every screen follows of an open session (see focus-store.ts). */
export const sharedFocus = (s: OpenSession): SharedFocus => ({ id: s.id, timer: s.timer, topic: sessionAbout(s), mandatory: s.mandatory });

function isSegment(x: unknown): x is PlannedSegment {
  if (!x || typeof x !== "object") return false;
  const s = x as Record<string, unknown>;
  return (s.kind === "focus" || s.kind === "break") && typeof s.minutes === "number" && s.minutes > 0;
}

/** Keeps only well-formed planned segments ({kind, minutes}); anything else in the jsonb is ignored. */
export function parseSegments(raw: unknown): PlannedSegment[] {
  return Array.isArray(raw) ? raw.filter(isSegment).map(({ kind, minutes }) => ({ kind, minutes })) : [];
}

/**
 * The stored form of a timer's plan. A break the student is taking rides along as a "pause" entry with its length,
 * which parseSegments skips and timerFromRow reads back.
 */
export function storedSegments(t: TimerSession): { kind: "focus" | "break" | "pause"; minutes: number }[] {
  const plan = t.segments.map(({ kind, minutes }) => ({ kind, minutes }));
  return t.pausedAt != null && t.breakMinutes ? [...plan, { kind: "pause" as const, minutes: t.breakMinutes }] : plan;
}

function pauseMinutes(raw: unknown): number | null {
  if (!Array.isArray(raw)) return null;
  const p = raw.find((x) => x && typeof x === "object" && (x as Record<string, unknown>).kind === "pause") as
    | { minutes?: unknown }
    | undefined;
  return typeof p?.minutes === "number" && p.minutes > 0 ? p.minutes : null;
}

export function toTechnique(raw: string): Technique {
  return raw === "stopwatch" || raw === "custom" ? raw : "pomodoro";
}

export function timerFromRow(row: SessionRow): TimerSession {
  return {
    technique: toTechnique(row.technique),
    segments: parseSegments(row.segments),
    startedAt: Date.parse(row.started_at),
    pausedMs: Number(row.paused_ms) || 0,
    pausedAt: row.paused_at ? Date.parse(row.paused_at) : null,
    breakMinutes: row.paused_at ? pauseMinutes(row.segments) : null,
  };
}
