"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { ExamStrip } from "@/components/exam/ExamStrip";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Icon, Modal } from "@/components/ui";
import { formatClock, formatMinutes } from "@/lib/format";
import { askForNotifications, everySecond, notify, ringAlarm, stopAlarm } from "@/lib/study-loop/alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { publishFocus } from "@/lib/study-loop/focus-store";
import { relativeDay } from "@/lib/study-loop/dates";
import type { RevisionOutcome } from "@/lib/study-loop/ladder";
import type { RevisionSlip } from "@/lib/study-loop/revisions";
import {
  changeSessionTimer,
  completeRevision,
  finishSession,
  startSession,
  updateSessionFocus,
  type StartSessionInput,
} from "@/lib/study-loop/server/actions";
import { setTodayGoal } from "@/lib/study-loop/server/plan-actions";
import type { TodayData } from "@/lib/study-loop/server/queries";
import type { OpenSession } from "@/lib/study-loop/session";
import {
  BREAK_MINUTES,
  LONG_BREAK_MINUTES,
  breakNote,
  breakView,
  canSkipBreak,
  changeTimer,
  computeTimer,
  customPlan,
  isBreakLength,
  isEarlyFinish,
  MAX_BREAK_MINUTES,
  pomodoroPlan,
  restartLoss,
  techniqueLabel,
  type TimerChange,
} from "@/lib/study-loop/timer";
import type { AgendaEntry, DaySummary } from "@/lib/study-loop/today";
import { FocusSetup, type FocusSetupValue } from "./FocusSetup";
import { GoalForm, type GoalScope } from "./GoalForm";
import { LiveRoom } from "./LiveRoom";
import { Schedule, type NewSlot } from "./Schedule";
import "./today-studio.css";
import "./plan-forms.css";

/** Revisions run as one 25-minute focus slot. */
const REVISION_MINUTES = 25;
/** Wait between automatic tries to save a session that has run out. */
const AUTO_FINISH_RETRY_MS = 15_000;
/** A break that is over rings once more after this long, in case the first ring was missed. */
const BREAK_REMINDER_MS = 60_000;

/** The timer a plan slot runs: its own length, or a Pomodoro when it has none. */
function slotPlan(p: Pick<AgendaEntry["planItem"], "kind" | "durationMinutes">): Pick<StartSessionInput, "technique" | "segments"> {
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
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setup, setSetup] = useState<FocusSetupValue | null>(null);
  const [buddyEvent, setBuddyEvent] = useState<BuddyEvent | null>(null);
  const eventId = useRef(0);
  const finishing = useRef(false);
  const lastSegment = useRef<number | null>(null);
  /** Where the current break's alarm stands: waiting to ring, or when it rang and whether the reminder has too. */
  const breakAlarm = useRef<"waiting" | { at: number; reminded: boolean } | null>(null);
  /** When the timer last tried to finish on its own, so a failed save is retried calmly, not every second. */
  const autoFinish = useRef<{ id: string; at: number } | null>(null);

  const emit = useCallback((type: BuddyEvent["type"], say?: string) => {
    eventId.current += 1;
    setBuddyEvent({ type, id: eventId.current, say });
  }, []);

  // Follow the server's view of the open session whenever the page re-renders with new data
  // (adjusting state during render rather than in an effect).
  const serverKey = data.openSession
    ? `${data.openSession.id}:${JSON.stringify(data.openSession.timer)}`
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
  // Other screens follow this session, so Buddy stays strict there and the alarm still rings.
  useEffect(() => publishFocus(session ? { id: session.id, timer: session.timer, topic: session.topic } : null), [session]);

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
    setConfirmRestart(false);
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

  // Alarms: a focus slot ends, a break ends, or the plan runs out (then the session finishes on its own).
  const onTick = useEffectEvent(() => {
    if (!session) return;
    const v = computeTimer(session.timer, serverClock.now());
    const rest = breakView(session.timer, serverClock.now());
    if (rest) {
      const alarm = breakAlarm.current;
      if (!rest.over) breakAlarm.current = "waiting";
      else if (alarm === "waiting") {
        breakAlarm.current = { at: serverClock.now(), reminded: false };
        ringAlarm();
        notify("Break\u2019s over", "Your focus timer is waiting for you.");
        toaster.show({ tone: "reminder", title: "Break\u2019s over.", body: "Press Resume focus when you\u2019re back, or add more minutes." });
      } else if (alarm && !alarm.reminded && serverClock.now() - alarm.at >= BREAK_REMINDER_MS) {
        alarm.reminded = true;
        ringAlarm();
        notify("Still on a break?", "Your focus timer is waiting for you.");
      }
      return;
    }
    breakAlarm.current = null;
    if (v.finished) {
      const tried = autoFinish.current?.id === session.id ? autoFinish.current : null;
      const at = serverClock.now();
      if (tried && at - tried.at < AUTO_FINISH_RETRY_MS) return;
      autoFinish.current = { id: session.id, at };
      if (!tried) {
        ringAlarm();
        notify("Session done", "Nice work. Your time is being logged.");
      }
      void finish();
      return;
    }
    const prev = lastSegment.current;
    lastSegment.current = v.segmentIndex;
    if (prev === null || prev === v.segmentIndex) return;
    ringAlarm();
    const seg = session.timer.segments[v.segmentIndex];
    if (seg.kind === "break") {
      notify("Break time", `${seg.minutes} min. Look away from the screen.`);
      toaster.show({ tone: "reminder", title: `Break time, ${seg.minutes} min.`, body: "Look away from the screen for a bit." });
      emit("break");
    } else {
      notify("Back to focus", `${seg.minutes} min of focus.`);
      toaster.show({ tone: "reminder", title: "Back to focus.", body: `${seg.minutes} min on the clock.` });
    }
  });
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    return everySecond(() => onTick());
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

  // ----------------------------------------------------------------------------- starting and breaks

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
      stopAlarm();
      lastSegment.current = 0;
      emit("session-start");
    },
    [session, toaster, emit],
  );

  const nextSlot = data.agenda.find((a) => a.status === "next");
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
    if (nextSlot) return startSlot(nextSlot);
    if (nextDue) return startRevision(nextDue);
    return start({ technique: "pomodoro", segments: pomodoroPlan() });
  };

  const startSlot = (a: AgendaEntry) => {
    const p = a.planItem;
    return start({
      ...slotPlan(p),
      subjectId: p.subjectId,
      topicId: p.topicId,
      planItemId: p.id,
      subject: p.subject,
      topic: p.topic ?? p.title,
    });
  };

  /** "Start now" in the Add slot form: the slot was just saved, so run it. */
  const startNewSlot = (s: NewSlot) => {
    const known = names(s.subjectId ?? null, s.topicId ?? null);
    return start({
      ...slotPlan(s),
      subjectId: s.subjectId,
      topicId: s.topicId,
      planItemId: s.id,
      subject: known.subject,
      topic: known.topic ?? s.title,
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

  const change = async (kind: TimerChange) => {
    if (!session || busy) return;
    const before = session;
    stopAlarm();
    // The student moved the clock, so the new segment is no surprise to ring about.
    lastSegment.current = null;
    setConfirmRestart(false);
    setSession({ ...before, timer: changeTimer(before.timer, kind, serverClock.now()) });
    setBusy(true);
    const res = await changeSessionTimer(before.id, kind);
    setBusy(false);
    if (!res.ok) {
      setSession(before);
      toaster.show({ tone: "danger", title: res.error });
      return;
    }
    serverClock.sync(res.serverNow);
    setSession((s) => (s && s.id === before.id ? { ...s, timer: res.timer } : s));
    if (kind === "break") emit("break");
    if (kind === "resume") {
      toaster.dismiss();
      emit("back");
    }
  };

  const onRestart = () => {
    if (!session || !view || busy) return;
    // Under a minute there is nothing worth asking about.
    if (restartLoss(session.timer, view) >= 60) setConfirmRestart(true);
    else void change("restart");
  };

  const onFinish = () => {
    if (!session || !view) return;
    if (isEarlyFinish(session.timer, view)) setConfirmEnd(true);
    else void finish();
  };

  // ----------------------------------------------------------------------------- render

  const { day, agenda } = data;

  const idleNames = setup ? names(setup.subjectId, setup.topicId) : null;
  const idleSubject = idleNames ? idleNames.subject : (nextSlot ? nextSlot.planItem.subject : nextDue?.subject);
  const idleTopic = idleNames
    ? idleNames.topic
    : nextSlot
      ? (nextSlot.planItem.topic ?? nextSlot.title)
      : nextDue?.topic;
  // What Start would run, so the idle clock shows the length it will count down from.
  const idle: Pick<StartSessionInput, "technique" | "segments"> = setup
    ? { technique: setup.technique, segments: planFor(setup) }
    : nextSlot
      ? slotPlan(nextSlot.planItem)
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
        subjectId: (nextSlot ? nextSlot.planItem.subjectId : nextDue?.subjectId) ?? null,
        topicId: (nextSlot ? nextSlot.planItem.topicId : nextDue?.topicId) ?? null,
        technique: "pomodoro",
        minutes: 25,
      });
  const doneMinutes = day.doneMinutes + (view ? Math.floor(view.focusSeconds / 60) : 0);

  // Timer face.
  const subject = session ? session.subject : (idleSubject ?? null);
  const topic = session ? session.topic : (idleTopic ?? null);
  const segment = view && view.segmentIndex >= 0 ? session?.timer.segments[view.segmentIndex] : undefined;
  const rest = session ? breakView(session.timer, clock) : null;
  const onBreak = !!rest || view?.mode === "break";
  const canResume = !!rest || (!!session && !!view && canSkipBreak(session.timer, view));
  const remaining = rest ? rest.remaining : view ? view.remaining : idleRemaining;
  // A focus ring fills up; a break ring drains.
  const breakSeconds = segment ? segment.minutes * 60 : 0;
  const ringShare = rest ? 1 - rest.progress : onBreak && view ? (breakSeconds ? view.remaining / breakSeconds : 0) : view ? (segment ? 1 - view.remaining / (segment.minutes * 60) : 1) : 0;
  const faceLabel = !view ? "Ready to focus" : rest?.over ? "Break\u2019s over" : onBreak ? "Break time" : "Focus Time";
  const breakOnly = !!session && !session.timer.segments.some((s) => s.kind === "focus") && session.timer.technique !== "stopwatch";
  const breakEnds = new Date(
    rest?.over && session?.timer.pausedAt != null
      ? session.timer.pausedAt + (session.timer.breakMinutes ?? BREAK_MINUTES) * 60_000
      : clock + remaining * 1000,
  ).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: data.timeZone });
  const note = !session || !view
    ? ""
    : rest
      ? view.segmentIndex < 0
        ? `${formatClock(view.remaining)} of focus so far`
        : `${formatClock(view.remaining)} of focus left when you\u2019re back`
      : breakNote(session.timer, view, clock, data.timeZone);
  const runningIndex = session?.planItemId ? agenda.findIndex((a) => a.id === session.planItemId) : -1;
  const slotIndex = runningIndex >= 0 ? runningIndex : nextSlot ? agenda.indexOf(nextSlot) : -1;
  const slotLabel = agenda.length && slotIndex >= 0 ? `Slot ${slotIndex + 1} of ${agenda.length}` : technique;

  return (
    <main id="main" className="st-main st-today">
      {/* While focus runs his post is beside the timer's buttons; otherwise the timer card's top edge. */}
      <RoamingBuddy
        mood={view?.status === "running" && view.mode === "focus" ? "focused" : "idle"}
        event={buddyEvent}
        home=".st-actions-buddy"
      />
      <ExamStrip {...data.exam} />
      <div className="st-today-top">
        <GoalCard
          goalSet={data.goalSet}
          goalMinutes={day.goalMinutes}
          doneMinutes={doneMinutes}
          status={doneMinutes >= day.goalMinutes && day.goalMinutes > 0 ? "done" : day.status}
          inProgress={!!session}
          onStart={() => {
            if (!busy) void startDefault();
          }}
        />

        <section aria-label="Focus timer" className="st-timer-zone">
          {/* Buddy's home perch: he roams the page and comes back here, and stays while a focus slot runs. */}
          <article className={`st-card st-timer${onBreak ? " is-break" : ""}${rest?.over ? " is-over" : ""}`}>
            <div className="st-timer-head">
              {onBreak ? (
                <span className="st-break-chip">
                  <Icon name="coffee" size={14} />
                  <span>On a break</span>
                </span>
              ) : (
                <button
                  type="button"
                  className="st-chip"
                  aria-haspopup="dialog"
                  aria-label={subject ? `${subject}. Change subject and timer` : "Pick a subject and timer"}
                  onClick={() => setSetupOpen((o) => !o)}
                >
                  {subject ?? "Pick a subject"}
                </button>
              )}
              <span className="st-meta st-nowrap">{onBreak ? `${rest?.over ? "Ended" : "Ends"} at ${breakEnds}` : slotLabel}</span>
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
                  {onBreak && <Icon name="coffee" size={20} className="st-ring-icon" />}
                  <span className="st-ring-label">{faceLabel}</span>
                  <span className="st-ring-time">{formatClock(remaining)}</span>
                  {topic && !breakOnly && <span className="st-ring-topic">{onBreak && canResume ? `Next: ${topic}` : topic}</span>}
                </div>
              </div>

              {onBreak ? (
                <div className="st-break-actions" role="group" aria-label="Break controls">
                  <div className="st-actions-buddy" aria-hidden="true" />
                  {canResume ? (
                    <button type="button" className="st-tbtn st-tbtn-break is-wide" onClick={() => void change("resume")} disabled={busy}>
                      <Icon name="play" size={16} />
                      <span>Resume focus</span>
                    </button>
                  ) : (
                    // The last break of the plan: nothing to go back to, so no focus is cut short.
                    <button type="button" className="st-tbtn st-tbtn-break is-wide" onClick={() => void finish()} disabled={busy}>
                      <Icon name="check" size={16} />
                      <span>{breakOnly ? "End break" : "Finish session"}</span>
                    </button>
                  )}
                  <button type="button" className="st-tbtn st-tbtn-rest" aria-label={`Add ${BREAK_MINUTES} minutes to the break`} onClick={() => void change("extend")} disabled={busy}>
                    +{BREAK_MINUTES} min
                  </button>
                  <button type="button" className="st-tbtn st-tbtn-rest" aria-label={`Add ${LONG_BREAK_MINUTES} minutes to the break`} onClick={() => void change("extend-long")} disabled={busy}>
                    +{LONG_BREAK_MINUTES} min
                  </button>
                  <BreakLength busy={busy} onSet={(breakMinutes) => void change({ breakMinutes })} />
                </div>
              ) : (
                <div className="st-timer-actions">
                  <div className="st-actions-buddy" aria-hidden="true" />
                  {session ? (
                    <button type="button" className="st-tbtn st-tbtn-dark" onClick={onRestart} disabled={busy}>
                      <Icon name="restart" size={16} />
                      <span>Restart</span>
                    </button>
                  ) : (
                    <button type="button" className="st-tbtn st-tbtn-dark" onClick={() => void startDefault()} disabled={busy}>
                      <Icon name="play" size={16} />
                      <span>Start</span>
                    </button>
                  )}
                  <button type="button" className="st-tbtn st-tbtn-soft" onClick={() => void change("break")} disabled={!session || busy}>
                    <Icon name="coffee" size={16} />
                    <span className="st-semibold">Break</span>
                  </button>
                  <button type="button" className="st-tbtn st-tbtn-finish" onClick={onFinish} disabled={!session || busy}>
                    <Icon name="stop" size={16} />
                    <span className="st-semibold">Finish</span>
                  </button>
                </div>
              )}
            </div>

            {note && (
              <div className="st-timer-note">
                <span className="st-meta">{note}</span>
              </div>
            )}

          </article>
          <Modal
            open={setupOpen && !onBreak}
            title={session ? "Change what you\u2019re studying" : "Set up your focus"}
            description={
              session
                ? "Switch the subject or topic. The clock keeps running."
                : "Pick a subject and topic, and how the timer should run."
            }
            size="sm"
            onClose={() => setSetupOpen(false)}
          >
            <FocusSetup
              choices={data.choices}
              value={setupValue}
              running={!!session}
              onSave={(v) => void saveSetup(v)}
              onCancel={() => setSetupOpen(false)}
            />
          </Modal>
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
          <Dialog
            open={confirmRestart}
            title="Restart this timer?"
            body={
              session && view
                ? `The clock starts over and the ${formatMinutes(Math.floor(restartLoss(session.timer, view) / 60))} on it won\u2019t be logged.`
                : undefined
            }
            cancelLabel="Keep going"
            confirmLabel="Restart"
            tone="danger"
            onCancel={() => setConfirmRestart(false)}
            onConfirm={() => void change("restart")}
          />
        </section>
      </div>

      <div className="st-today-bottom">
        <Schedule
          today={data.today}
          agenda={agenda}
          ahead={data.ahead}
          choices={data.choices}
          runningId={session?.planItemId ?? null}
          onBreak={onBreak}
          onStart={(a) => void startSlot(a)}
          onStartNow={session ? null : (slot) => void startNewSlot(slot)}
          timeZone={data.timeZone}
          routine={data.routine}
        />
        <LiveRoom viewerName={data.viewerName} subject={subject} />
      </div>
    </main>
  );
}

/** Type a break length and the break counts down from it. */
function BreakLength({ busy, onSet }: { busy: boolean; onSet: (minutes: number) => void }) {
  const [text, setText] = useState("15");
  const minutes = text.trim() === "" ? NaN : Number(text);
  const ok = isBreakLength(minutes);
  return (
    <form
      className="st-break-set"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) onSet(minutes);
      }}
    >
      <label className="st-break-field">
        <span className="sr-only">Break length in minutes, 1 to {MAX_BREAK_MINUTES}</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_BREAK_MINUTES}
          step={1}
          value={text}
          aria-invalid={!ok}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
        />
        <span aria-hidden="true">min</span>
      </label>
      <button type="submit" aria-label="Set break length" disabled={!ok || busy}>
        Set
      </button>
    </form>
  );
}

/** Circumference of the timer ring (r = 70). */
const RING_C = 2 * Math.PI * 70;
/** Circumference of the goal ring (r = 26). */
const GOAL_C = 2 * Math.PI * 26;

const STATUS_WORD: Record<DaySummary["status"], string> = {
  "on-track": "On track",
  behind: "Behind plan",
  done: "Goal met",
  "not-started": "Not started",
};

function GoalCard({
  goalSet,
  goalMinutes,
  doneMinutes,
  status,
  inProgress,
  onStart,
}: {
  /** Set already, so it can't change until tomorrow. */
  goalSet: boolean;
  goalMinutes: number;
  doneMinutes: number;
  status: DaySummary["status"];
  inProgress: boolean;
  onStart: () => void;
}) {
  const toaster = useToaster();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveGoal = async (minutes: number, scope: GoalScope) => {
    setSaving(true);
    setError(null);
    const res = await setTodayGoal(minutes, scope);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setEditing(false);
    toaster.show({
      tone: "success",
      title: `Today\u2019s goal is ${formatMinutes(minutes)}.`,
      body: scope === "usual" ? "It\u2019s your goal from now on, too." : undefined,
    });
  };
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
          {goalSet ? (
            <span className="st-goal-locked">
              <Icon name="lock" size={12} />
              Set for today
            </span>
          ) : (
            <button type="button" className="st-goal-edit" aria-haspopup="dialog" onClick={() => setEditing(true)}>
              Set today&rsquo;s goal
            </button>
          )}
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

      <Modal
        open={editing && !goalSet}
        title={"Set today\u2019s goal"}
        description={"How much focus time you aim for. You can set it once a day, so it can\u2019t be changed until tomorrow."}
        size="sm"
        onClose={() => {
          setEditing(false);
          setError(null);
        }}
      >
        <GoalForm
          minutes={goal}
          busy={saving}
          error={error}
          onSave={(m, scope) => void saveGoal(m, scope)}
          onCancel={() => {
            setEditing(false);
            setError(null);
          }}
        />
      </Modal>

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
          <span>Start next slot</span>
        </button>
      </div>
    </section>
  );
}
