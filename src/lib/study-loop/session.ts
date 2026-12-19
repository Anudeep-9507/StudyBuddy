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

/** An open session as Today passes it to the browser. */
export interface OpenSession {
  id: string;
  timer: TimerSession;
  subjectId: string | null;
  subject: string | null;
  topicId: string | null;
  topic: string | null;
  planItemId: string | null;
  revisionId: string | null;
}

function isSegment(x: unknown): x is PlannedSegment {
  if (!x || typeof x !== "object") return false;
  const s = x as Record<string, unknown>;
  return (s.kind === "focus" || s.kind === "break") && typeof s.minutes === "number" && s.minutes > 0;
}

/** Keeps only well-formed planned segments ({kind, minutes}); anything else in the jsonb is ignored. */
export function parseSegments(raw: unknown): PlannedSegment[] {
  return Array.isArray(raw) ? raw.filter(isSegment).map(({ kind, minutes }) => ({ kind, minutes })) : [];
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
  };
}
