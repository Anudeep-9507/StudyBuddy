"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { PerchedBuddy } from "@/components/shell/PerchedBuddy";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Icon } from "@/components/ui";
import { formatClock, formatMinutes } from "@/lib/format";
import { askForNotifications, chime, notify } from "@/lib/study-loop/alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { relativeDay } from "@/lib/study-loop/dates";
import type { RevisionOutcome } from "@/lib/study-loop/ladder";
import { useRain } from "@/lib/study-loop/rain";
import type { RevisionSlip } from "@/lib/study-loop/revisions";
import {
  completeRevision,
  finishSession,
  pauseSession,
  resumeSession,
  startSession,
  updateSessionFocus,
  type StartSessionInput,
} from "@/lib/study-loop/server/actions";
import type { TodayData } from "@/lib/study-loop/server/queries";
import type { OpenSession } from "@/lib/study-loop/session";
import {
  breakNote,
  computeTimer,
  customPlan,
  isEarlyFinish,
  pauseTimer,
  pomodoroPlan,
  resumeTimer,
  techniqueLabel,
} from "@/lib/study-loop/timer";
import type { AgendaEntry, DaySummary } from "@/lib/study-loop/today";
import { FocusSetup, type FocusSetupValue } from "./FocusSetup";
import { LiveRoom } from "./LiveRoom";
import "./today-studio.css";

/** Revisions run as one 25-minute focus block. */
const REVISION_MINUTES = 25;
/** Wait between automatic tries to save a session that has run out. */
const AUTO_FINISH_RETRY_MS = 15_000;

/** The timer a plan block runs: its own length, or a Pomodoro when it has none. */
function blockPlan(p: AgendaEntry["planItem"]): Pick<StartSessionInput, "technique" | "segments"> {
  if (p.kind === "break") return { technique: "custom", segments: [{ kind: "break", minutes: p.durationMinutes || 5 }] };
  if (p.durationMinutes) return { technique: "custom", segments: customPlan(p.durationMinutes) };
  return { technique: "pomodoro", segments: pomodoroPlan() };
}

interface Target extends StartSessionInput {
  subject?: string | null;
  topic?: string | null;
}

/**
 * The Studio Today screen (Stitch "Today (Rich Studio)"): today's goal and the focus timer on top, the
 * schedule and the live room below. The server loads everything (see loadToday); this component owns the running
 * timer and turns taps into Server Actions, with a Toast for each result.
 */
export function TodayStudio({ data }: { data: TodayData }) {
  const toaster = useToaster();
  const [session, setSession] = useState<OpenSession | null>(data.openSession);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setup, setSetup] = useState<FocusSetupValue | null>(null);
  const [buddyEvent, setBuddyEvent] = useState<BuddyEvent | null>(null);
  const eventId = useRef(0);
  const finishing = useRef(false);
  const lastSegment = useRef<number | null>(null);
  /** When the timer last tried to finish on its own, so a failed save is retried calmly, not every second. */
  const autoFinish = useRef<{ id: string; at: number } | null>(null);

  const emit = useCallback((type: BuddyEvent["type"], say?: string) => {
    eventId.current += 1;
    setBuddyEvent({ type, id: eventId.current, say });
  }, []);

  // Follow the server's view of the open session whenever the page re-renders with new data
  // (adjusting state during render rather than in an effect).
  const serverKey = data.openSession
    ? `${data.openSession.id}:${data.openSession.timer.pausedAt}:${data.openSession.timer.pausedMs}`
    : "none";
  const [seenKey, setSeenKey] = useState(serverKey);
  if (seenKey !== serverKey) {
    setSeenKey(serverKey);
    setSession(data.openSession);
  }
  useEffect(() => serverClock.sync(data.serverNow), [data.serverNow]);

  const tick = useServerClock();
  const clock = tick ?? data.serverNow;
  const view = session ? computeTimer(session.timer, clock) : null;

  // ----------------------------------------------------------------------------- finishing

  const askOutcome = useCallback(
    (revisionId: string, topic: string) => {
      const record = async (outcome: RevisionOutcome) => {
        toaster.dismiss();
        const res = await completeRevision(revisionId, outcome);
        if (!res.ok) {
          toaster.show({ tone: "danger", title: res.error });
          return;
        }
        toaster.show({
          tone: "success",
          title: `${topic} revised.`,
          body:
            res.nextDueOn && res.nextRound
              ? `Revision ${res.nextRound} of ${res.totalRounds} is ${relativeDay(res.nextDueOn, data.today)}.`
              : `That was the last of ${res.totalRounds} revisions.`,
        });
      };
      toaster.show({
        tone: "reminder",
        title: `How did ${topic} go?`,
        body: "Shaky moves the next one to tomorrow.",
        action: (
          <span className="sl-toast-actions">
            <Button size="sm" variant="soft" icon="check" onClick={() => void record("got_it")}>
              Got it
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void record("shaky")}>
              Shaky
            </Button>
          </span>
        ),
      });
    },
    [toaster, data.today],
  );

  const finish = useCallback(async () => {
    if (!session || finishing.current) return;
    finishing.current = true;
    setConfirmEnd(false);
    setBusy(true);
    const ended = session;
    const res = await finishSession(ended.id);
    setBusy(false);
    finishing.current = false;
    if (!res.ok) {
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    setSession(null);
    lastSegment.current = null;
    const minutes = Math.round(res.focusSeconds / 60);
    emit("session-done", minutes ? `Session done. ${formatMinutes(minutes)} logged.` : undefined);
    if (res.revisionId) {
      askOutcome(res.revisionId, ended.topic ?? "This topic");
    } else {
      toaster.show({
        tone: "success",
        title: minutes ? `${formatMinutes(minutes)} logged.` : "Session ended.",
        body: ended.subject ? `${ended.subject}${ended.topic ? `, ${ended.topic}` : ""}` : undefined,
      });
    }
  }, [session, toaster, emit, askOutcome]);

  // Segment changes: chime, a reminder Toast and Buddy. When the plan runs out, finish on its own.
  const onTick = useEffectEvent(() => {
    if (!session) return;
    const v = computeTimer(session.timer, serverClock.now());
    if (v.status !== "running") return;
    if (v.finished) {
      const tried = autoFinish.current?.id === session.id ? autoFinish.current : null;
      const at = serverClock.now();
      if (tried && at - tried.at < AUTO_FINISH_RETRY_MS) return;
      autoFinish.current = { id: session.id, at };
      if (!tried) {
        chime();
        notify("Session done", "Nice work. Your time is being logged.");
      }
      void finish();
      return;
    }
    const prev = lastSegment.current;
    lastSegment.current = v.segmentIndex;
    if (prev === null || prev === v.segmentIndex) return;
    chime();
    const seg = session.timer.segments[v.segmentIndex];
    if (seg.kind === "break") {
      notify("Break time", `${seg.minutes} min. Look away from the screen.`);
      toaster.show({ tone: "reminder", title: `Break time, ${seg.minutes} min.`, body: "Look away from the screen for a bit." });
      emit("break");
    } else {
      notify("Back to focus", `${seg.minutes} min of focus.`);
      toaster.show({ tone: "reminder", title: "Back to focus.", body: `${seg.minutes} min, then you\u2019re done.` });
    }
  });
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    const id = window.setInterval(onTick, 1000);
    return () => window.clearInterval(id);
  }, [sessionId]);

  const focusing = view?.status === "running" && view.mode === "focus";
  // Buddy notices when the tab is left mid-focus.
  useEffect(() => {
    if (!focusing) return;
    let left = false;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") left = true;
      else if (left) {
        left = false;
        emit("distracted");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [focusing, emit]);

  // ----------------------------------------------------------------------------- starting and pausing

  const start = useCallback(
    async (target: Target) => {
      if (session) {
        toaster.show({ tone: "info", title: "A session is already running.", body: "Finish it first, then start the next one." });
        return;
      }
      askForNotifications();
      setBusy(true);
      const { subject, topic, ...input } = target;
      const res = await startSession(input);
      setBusy(false);
      if (!res.ok) {
        toaster.show({ tone: "danger", title: res.error });
        return;
      }
      serverClock.sync(res.serverNow);
      setSession({ ...res.session, subject: res.session.subject ?? subject ?? null, topic: res.session.topic ?? topic ?? null });
      lastSegment.current = 0;
      emit("session-start");
    },
    [session, toaster, emit],
  );

  const nextBlock = data.agenda.find((a) => a.status === "next");
  const nextDue = data.inbox.due[0] ?? data.inbox.overdue[0];

  const names = (subjectId: string | null, topicId: string | null) => {
    const subj = data.choices.find((c) => c.id === subjectId);
    const topic = subj?.topics.find((t) => t.id === topicId);
    return { subject: subj?.name ?? null, topic: topic ? topic.name.split(" \u00b7 ").pop() ?? topic.name : null };
  };

  const planFor = (v: FocusSetupValue) =>
    v.technique === "stopwatch" ? [] : v.technique === "custom" ? customPlan(v.minutes) : pomodoroPlan();

  const saveSetup = async (v: FocusSetupValue) => {
    setSetupOpen(false);
    if (!session) {
      setSetup(v);
      return;
    }
    const before = session;
    setSession({ ...before, subjectId: v.subjectId, topicId: v.topicId, ...names(v.subjectId, v.topicId) });
    const res = await updateSessionFocus(before.id, v.subjectId, v.topicId);
    if (!res.ok) {
      setSession(before);
      toaster.show({ tone: "danger", title: res.error });
    }
  };

  const startDefault = () => {
    if (setup) {
      return start({
        technique: setup.technique,
        segments: planFor(setup),
        subjectId: setup.subjectId,
        topicId: setup.topicId,
        ...names(setup.subjectId, setup.topicId),
      });
    }
    if (nextBlock) return startBlock(nextBlock);
    if (nextDue) return startRevision(nextDue);
    return start({ technique: "pomodoro", segments: pomodoroPlan() });
  };

  const startBlock = (a: AgendaEntry) => {
    const p = a.planItem;
    return start({
      ...blockPlan(p),
      subjectId: p.subjectId,
      topicId: p.topicId,
      planItemId: p.id,
      subject: p.subject,
      topic: p.topic ?? p.title,
    });
  };

  const startRevision = (r: RevisionSlip) =>
    start({
      technique: "custom",
      segments: customPlan(REVISION_MINUTES),
      subjectId: r.subjectId,
      topicId: r.topicId,
      revisionId: r.id,
      subject: r.subject,
      topic: r.topic,
    });

  const togglePause = async () => {
    if (!session || !view) return;
    const before = session;
    const t = serverClock.now();
    if (view.status === "running") {
      setSession({ ...before, timer: pauseTimer(before.timer, t) });
      const res = await pauseSession(before.id);
      if (!res.ok) {
        setSession(before);
        toaster.show({ tone: "danger", title: res.error });
      }
    } else {
      setSession({ ...before, timer: resumeTimer(before.timer, t) });
      const res = await resumeSession(before.id);
      if (!res.ok) {
        setSession(before);
        toaster.show({ tone: "danger", title: res.error });
      } else {
        setSession((s) => (s && s.id === before.id ? { ...s, timer: { ...s.timer, pausedMs: res.pausedMs, pausedAt: null } } : s));
      }
    }
  };

  const onFinish = () => {
    if (!session || !view) return;
    if (isEarlyFinish(session.timer, view)) setConfirmEnd(true);
    else void finish();
  };

  // ----------------------------------------------------------------------------- render

  const { day, agenda } = data;
  const [rainOn, toggleRain] = useRain();

  const idleNames = setup ? names(setup.subjectId, setup.topicId) : null;
  const idleSubject = idleNames ? idleNames.subject : (nextBlock ? nextBlock.planItem.subject : nextDue?.subject);
  const idleTopic = idleNames
    ? idleNames.topic
    : nextBlock
      ? (nextBlock.planItem.topic ?? nextBlock.title)
      : nextDue?.topic;
  // What Start would run, so the idle clock shows the length it will count down from.
  const idle: Pick<StartSessionInput, "technique" | "segments"> = setup
    ? { technique: setup.technique, segments: planFor(setup) }
    : nextBlock
      ? blockPlan(nextBlock.planItem)
      : nextDue
        ? { technique: "custom", segments: customPlan(REVISION_MINUTES) }
        : { technique: "pomodoro", segments: pomodoroPlan() };
  const technique = session
    ? techniqueLabel(session.timer.technique, session.timer.segments)
    : techniqueLabel(idle.technique, idle.segments);
  const idleRemaining = idle.segments.length ? idle.segments[0].minutes * 60 : 0;
  const setupValue: FocusSetupValue = session
    ? { subjectId: session.subjectId, topicId: session.topicId, technique: session.timer.technique, minutes: 25 }
    : (setup ?? {
        subjectId: (nextBlock ? nextBlock.planItem.subjectId : nextDue?.subjectId) ?? null,
        topicId: (nextBlock ? nextBlock.planItem.topicId : nextDue?.topicId) ?? null,
        technique: "pomodoro",
        minutes: 25,
      });
  const doneMinutes = day.doneMinutes + (view ? Math.floor(view.focusSeconds / 60) : 0);

  // Timer face.
  const subject = session ? session.subject : (idleSubject ?? null);
  const topic = session ? session.topic : (idleTopic ?? null);
  const segment = view && view.segmentIndex >= 0 ? session?.timer.segments[view.segmentIndex] : undefined;
  const remaining = view ? view.remaining : idleRemaining;
  const ringShare = view ? (segment ? 1 - view.remaining / (segment.minutes * 60) : 1) : 0;
  const faceLabel = !view ? "Ready to focus" : view.status === "paused" ? "Paused" : view.mode === "break" ? "Break Time" : "Focus Time";
  const runningIndex = session?.planItemId ? agenda.findIndex((a) => a.id === session.planItemId) : -1;
  const blockIndex = runningIndex >= 0 ? runningIndex : nextBlock ? agenda.indexOf(nextBlock) : -1;
  const blockLabel = agenda.length && blockIndex >= 0 ? `Block ${blockIndex + 1} of ${agenda.length}` : technique;

  const onPrimary = () => {
    if (busy) return;
    if (session) void togglePause();
    else void startDefault();
  };

  return (
    <main id="main" className="st-main st-today">
      <div className="st-today-top">
        <GoalCard
          goalMinutes={day.goalMinutes}
          doneMinutes={doneMinutes}
          status={doneMinutes >= day.goalMinutes && day.goalMinutes > 0 ? "done" : day.status}
          inProgress={!!session}
          onStart={() => {
            if (!busy) void startDefault();
          }}
        />

        <section aria-label="Focus timer" className="st-timer-zone">
          <div className="st-timer-buddy">
            <PerchedBuddy mood={view?.status === "running" && view.mode === "focus" ? "focused" : "idle"} event={buddyEvent} size={60} align="right" />
          </div>
          <article className="st-card st-timer">
            <div className="st-timer-head">
              <button
                type="button"
                className="st-chip"
                aria-expanded={setupOpen}
                aria-label={subject ? `${subject}. Change subject and timer` : "Pick a subject and timer"}
                onClick={() => setSetupOpen((o) => !o)}
              >
                {subject ?? "Pick a subject"}
              </button>
              <span className="st-meta st-nowrap">{blockLabel}</span>
            </div>

            <div className="st-timer-body">
              <div className="st-ring">
                <svg viewBox="0 0 160 160" aria-hidden="true">
                  <circle cx="80" cy="80" r="70" className="st-ring-track" strokeWidth="9" fill="none" />
                  <circle
                    cx="80"
                    cy="80"
                    r="70"
                    className="st-ring-fill"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={RING_C}
                    strokeDashoffset={RING_C * (1 - Math.min(1, Math.max(0, ringShare)))}
                    fill="none"
                  />
                </svg>
                <div className="st-ring-face" role="timer" aria-live="off" aria-label={`${faceLabel}, ${formatClock(remaining)}`}>
                  <span className="st-ring-label">{faceLabel}</span>
                  <span className="st-ring-time">{formatClock(remaining)}</span>
                  {topic && <span className="st-ring-topic">{topic}</span>}
                </div>
              </div>

              <div className="st-timer-actions">
                <button type="button" className="st-tbtn st-tbtn-dark" onClick={onPrimary} disabled={busy}>
                  <Icon name={view?.status === "running" ? "pause" : "play"} size={16} />
                  <span>{!session ? "Start" : view?.status === "running" ? "Pause" : "Resume"}</span>
                </button>
                <button type="button" className={rainOn ? "st-tbtn st-tbtn-soft is-on" : "st-tbtn st-tbtn-soft"} aria-pressed={rainOn} onClick={toggleRain}>
                  <Icon name="cloud-rain" size={16} />
                  <span className="st-semibold">{rainOn ? "Rain on" : "Rain"}</span>
                </button>
                <button type="button" className="st-tbtn st-tbtn-finish" onClick={onFinish} disabled={!session || busy}>
                  <Icon name="stop" size={16} />
                  <span className="st-semibold">Finish</span>
                </button>
              </div>
            </div>

            {view && session && breakNote(session.timer, view, clock, data.timeZone) && (
              <p className="st-meta st-timer-note">{breakNote(session.timer, view, clock, data.timeZone)}</p>
            )}

            {setupOpen && (
              <FocusSetup
                choices={data.choices}
                value={setupValue}
                running={!!session}
                onSave={(v) => void saveSetup(v)}
                onCancel={() => setSetupOpen(false)}
              />
            )}
          </article>
          <Dialog
            open={confirmEnd}
            title="End this session early?"
            body={view ? `${formatMinutes(Math.floor(view.focusSeconds / 60))} so far will be logged.` : undefined}
            cancelLabel="Keep going"
            confirmLabel="End session"
            tone="danger"
            onCancel={() => setConfirmEnd(false)}
            onConfirm={() => void finish()}
          />
        </section>
      </div>

      <div className="st-today-bottom">
        <Schedule agenda={agenda} runningId={session?.planItemId ?? null} onStart={(a) => void startBlock(a)} />
        <LiveRoom viewerName={data.viewerName} subject={subject} />
      </div>
    </main>
  );
}

/** Circumference of the timer ring (r = 70). */
const RING_C = 2 * Math.PI * 70;
/** Circumference of the goal ring (r = 26). */
const GOAL_C = 2 * Math.PI * 26;

/** "50m" under an hour, "1h 05m" above: the schedule's compact durations. */
function shortMinutes(m: number): string {
  return m < 60 ? `${Math.max(0, Math.round(m))}m` : formatMinutes(m);
}

const STATUS_WORD: Record<DaySummary["status"], string> = {
  "on-track": "On track",
  behind: "Behind plan",
  done: "Goal met",
  "not-started": "Not started",
};

function GoalCard({
  goalMinutes,
  doneMinutes,
  status,
  inProgress,
  onStart,
}: {
  goalMinutes: number;
  doneMinutes: number;
  status: DaySummary["status"];
  inProgress: boolean;
  onStart: () => void;
}) {
  const goal = Math.max(0, goalMinutes);
  const share = goal ? Math.min(1, doneMinutes / goal) : 1;
  const left = Math.max(0, goal - doneMinutes);
  // One segment per hour of the target (the "4-hour commitment" bar), between 1 and 8.
  const count = Math.min(8, Math.max(1, Math.ceil(goal / 60)));
  const per = goal / count || 1;
  const current = Math.floor(doneMinutes / per);
  return (
    <section aria-label={"Today\u2019s goal"} className="st-goal">
      <div className="st-goal-head">
        <span className="st-goal-kicker">Today&rsquo;s Goal</span>
        <span className={`st-goal-status is-${status}`}>
          <span className="st-goal-status-dot" aria-hidden="true" />
          {STATUS_WORD[status]}
        </span>
      </div>

      <div className="st-goal-metric">
        <div className="st-goal-numbers">
          <div className="st-goal-done">{formatMinutes(doneMinutes).replace(/^(\d+) min$/, "$1m")}</div>
          <span className="st-goal-sub">
            of {formatMinutes(goal)} daily target · {left ? `${formatMinutes(left)} left` : "goal met"}
          </span>
        </div>
        <div className="st-goal-ring">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="26" className="st-goal-ring-track" strokeWidth="6" fill="none" />
            <circle
              cx="32"
              cy="32"
              r="26"
              className="st-goal-ring-fill"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={GOAL_C}
              strokeDashoffset={GOAL_C * (1 - share)}
              fill="none"
            />
          </svg>
          <span className="st-goal-pct">{Math.round(share * 100)}%</span>
        </div>
      </div>

      <div className="st-goal-foot">
        <div className="st-goal-bars" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className={
                i < current ? "is-done" : i === current && (doneMinutes > i * per || inProgress) ? "is-now" : undefined
              }
            />
          ))}
        </div>
        <button type="button" className="st-goal-cta" onClick={onStart}>
          <Icon name="play" size={16} />
          <span>Start next block</span>
        </button>
      </div>
    </section>
  );
}

function Schedule({
  agenda,
  runningId,
  onStart,
}: {
  agenda: AgendaEntry[];
  runningId: string | null;
  onStart: (a: AgendaEntry) => void;
}) {
  const done = agenda.filter((a) => a.status === "done").length;
  const total = agenda.reduce((n, a) => n + (a.planItem.durationMinutes ?? 0), 0);
  const stateOf = (a: AgendaEntry) => (a.id === runningId ? "now" : a.status === "now" && !runningId ? "next" : a.status);
  return (
    <section aria-label={"Today\u2019s schedule"} className="st-card st-schedule">
      <div className="st-schedule-top">
        <div className="st-schedule-head">
          <h2 className="st-card-title">Today&rsquo;s Schedule</h2>
          <span className="st-meta">
            {agenda.length} {agenda.length === 1 ? "block" : "blocks"}
          </span>
        </div>

        {agenda.length ? (
          <ol className="st-timeline">
            {agenda.map((a, i) => {
              const state = stateOf(a);
              const prev = i > 0 ? stateOf(agenda[i - 1]) : null;
              const minutes = a.planItem.durationMinutes;
              return (
                <li key={a.id} className={`st-block is-${state}`}>
                  <span className="st-block-time">{a.time}</span>
                  <div className="st-block-rail">
                    {i > 0 && <span aria-hidden="true" className={prev === "done" ? "st-rail-up is-lit" : "st-rail-up"} />}
                    {i < agenda.length - 1 && (
                      <span aria-hidden="true" className={state === "done" ? "st-rail-down is-lit" : "st-rail-down"} />
                    )}
                    <span className="st-block-node">
                      {state === "done" && <Icon name="check" size={12} />}
                      {state === "now" && <span className="st-block-pulse st-live-pulse" />}
                    </span>
                  </div>
                  <div className="st-block-row">
                    <span className="st-block-title">
                      {a.title}
                      <span className="sr-only">
                        {state === "done" ? ", done" : state === "now" ? ", in focus" : state === "skipped" ? ", skipped" : ""}
                      </span>
                    </span>
                    {state === "now" ? (
                      <span className="st-block-pill">In focus</span>
                    ) : state === "next" ? (
                      <button type="button" className="st-btn st-btn-primary st-btn-h7" onClick={() => onStart(a)}>
                        Start
                      </button>
                    ) : state === "skipped" ? (
                      <span className="st-meta">Skipped</span>
                    ) : (
                      minutes != null && <span className="st-meta">{shortMinutes(minutes)}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="st-schedule-empty">
            Nothing planned for today. Plan a few study blocks and they line up here, with the next one ready to start.
          </p>
        )}
      </div>

      <div className="st-schedule-foot">
        <span>
          {agenda.length
            ? `${done} of ${agenda.length} blocks completed · ${total ? `${formatMinutes(total)} total` : "no durations set"}`
            : "No blocks yet"}
        </span>
        <Link href="/planner" className="st-link">
          {agenda.length ? "Open calendar" : "Plan today"}
        </Link>
      </div>
    </section>
  );
}
