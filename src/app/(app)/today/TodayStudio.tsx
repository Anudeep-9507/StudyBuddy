"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { ExamStrip } from "@/components/exam/ExamStrip";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { listenTimerCues } from "@/components/shell/TimerAlarm";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Icon, Modal } from "@/components/ui";
import { ClickWord } from "@/components/ui/ClickWord";
import { formatClock, formatMinutes } from "@/lib/format";
import { askForNotifications, everySecond } from "@/lib/study-loop/alarm";
import { answerBreakAlarm, timerKey, useLastBreakAlarm } from "@/lib/study-loop/break-alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { publishFocus } from "@/lib/study-loop/focus-store";
import { clockTime, localDate, relativeDay } from "@/lib/study-loop/dates";
import type { TimerCue } from "@/lib/study-loop/notices";
import { playSlotDone } from "@/lib/study-loop/slot-done";
import { takeTimerControl } from "@/lib/study-loop/timer-control";
import {
  changeSessionTimer,
  completeRevision,
  finishSession,
  startSession,
  updateSessionFocus,
} from "@/lib/study-loop/server/actions";
import { setTodayGoal } from "@/lib/study-loop/server/plan-actions";
import type { TodayData } from "@/lib/study-loop/server/queries";
import { sessionAbout, type OpenSession } from "@/lib/study-loop/session";
import {
  BREAK_MINUTES,
  LONG_BREAK_MINUTES,
  breakNote,
  breakView,
  canSkipBreak,
  changeTimer,
  computeTimer,
  isBreakLength,
  isEarlyFinish,
  plannedFocusSeconds,
  ranFullTime,
  MAX_BREAK_MINUTES,
  restartLoss,
  slotTimer,
  techniqueLabel,
  type TimerChange,
} from "@/lib/study-loop/timer";
import type { AgendaEntry, DaySummary } from "@/lib/study-loop/today";
import { FocusSetup, type FocusSetupValue } from "./FocusSetup";
import { GoalForm, type GoalScope } from "./GoalForm";
import { LiveRoom } from "./LiveRoom";
import { Schedule, type OpenRequest } from "./Schedule";
import { SlotSteps } from "./SlotSteps";
import "./today-studio.css";
import "./plan-forms.css";

/** Wait between automatic tries to save a session that has run out. */
const AUTO_FINISH_RETRY_MS = 15_000;
/** How long the ring shows that the sound was turned off, when it isn't waiting on a finished break. */
const MUTED_MS = 4000;

/**
 * The Studio Today screen (Stitch "Today (Rich Studio)"): today's goal and focus mode on top, the
 * schedule and the live room below. The server loads everything (see loadToday); this component owns the running
 * timer and turns taps into Server Actions, with a Toast for each result.
 */
export function TodayStudio({ data }: { data: TodayData }) {
  const toaster = useToaster();
  const router = useRouter();
  const [session, setSession] = useState<OpenSession | null>(data.openSession);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [request, setRequest] = useState<OpenRequest | null>(null);
  /** The sound was just turned off from the ring. */
  const [justMuted, setJustMuted] = useState(false);
  const [buddyEvent, setBuddyEvent] = useState<BuddyEvent | null>(null);
  const eventId = useRef(0);
  const finishing = useRef(false);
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

  const alarm = useLastBreakAlarm();
  const tick = useServerClock();
  const clock = tick ?? data.serverNow;
  const view = session ? computeTimer(session.timer, clock) : null;
  /** What the session is about: its topic, or the name of its slot. */
  const sessionTopic = session ? sessionAbout(session) : null;
  // Other screens follow this session, so Buddy stays strict there and the alarm still rings.
  useEffect(() => publishFocus(session ? { id: session.id, timer: session.timer, topic: sessionTopic } : null), [session, sessionTopic]);

  // ----------------------------------------------------------------------------- finishing

  const askOutcome = useCallback(
    (revisionId: string, ended: OpenSession) => {
      const topic = ended.topic ?? "This topic";
      /** Either answer marks the revision done. Add revision then opens the Revision page's form with this topic picked. */
      const record = async (addMore: boolean) => {
        toaster.dismiss();
        const res = await completeRevision(revisionId, "got_it");
        if (!res.ok) {
          toaster.show({ tone: "danger", title: res.error });
          return;
        }
        if (addMore) {
          const query = new URLSearchParams({ add: String(Date.now()) });
          if (ended.subjectId) query.set("subject", ended.subjectId);
          if (ended.topicId) query.set("topic", ended.topicId);
          router.push(`/revision?${query}`);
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
        body: "Either answer marks this revision done.",
        action: (
          <span className="sl-toast-actions">
            <Button size="sm" variant="soft" icon="check" onClick={() => void record(false)}>
              Got it
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void record(true)}>
              Add revision
            </Button>
          </span>
        ),
      });
    },
    [toaster, router, data.today],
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
    // A slot that ends with a break has the break's alarm instead.
    if (res.slotDone && ended.timer.segments.at(-1)?.kind === "focus") playSlotDone(ended.id);
    const minutes = Math.floor(res.focusSeconds / 60);
    emit("session-done", minutes ? `Session done. ${formatMinutes(minutes)} logged.` : undefined);
    if (res.unfinished) {
      toaster.show({
        tone: "info",
        title: minutes ? `${formatMinutes(minutes)} logged. Slot not done yet.` : "Slot not done yet.",
        body: `${res.unfinished} is mandatory, so it needs its full time.`,
      });
    } else if (res.revisionId) {
      askOutcome(res.revisionId, ended);
    } else {
      toaster.show({
        tone: "success",
        title: minutes ? `${formatMinutes(minutes)} logged.` : "Session ended.",
        body: ended.subject ? `${ended.subject}${ended.topic ? `, ${ended.topic}` : ""}` : undefined,
      });
    }
  }, [session, toaster, emit, askOutcome]);

  // The plan has run out: log it. The alarm itself belongs to the shell's TimerAlarm, which rings on every screen.
  const onTick = useEffectEvent(() => {
    if (!session) return;
    const at = serverClock.now();
    if (session.timer.pausedAt != null || !computeTimer(session.timer, at).finished) return;
    if (autoFinish.current?.id === session.id && at - autoFinish.current.at < AUTO_FINISH_RETRY_MS) return;
    autoFinish.current = { id: session.id, at };
    void finish();
  });
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    return everySecond(() => onTick());
  }, [sessionId]);

  // A planned break starts without a sound: a toast and Buddy say so.
  const onCue = useEffectEvent((cue: TimerCue) => {
    if (cue.stage !== "break") return;
    toaster.show({ tone: "reminder", title: "Break time.", body: cue.body });
    emit("break");
  });
  useEffect(() => listenTimerCues((cue) => onCue(cue)), []);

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
    async (planItemId: string) => {
      if (session) {
        toaster.show({ tone: "info", title: "A session is already running.", body: "Finish it first, then start the next one." });
        return;
      }
      askForNotifications();
      setBusy(true);
      const res = await startSession(planItemId);
      setBusy(false);
      if (!res.ok) {
        toaster.show({ tone: "danger", title: res.error });
        return;
      }
      serverClock.sync(res.serverNow);
      setSession(res.session);
      emit("session-start");
    },
    [session, toaster, emit],
  );

  const nextSlot = data.agenda.find((a) => a.status === "next");

  const names = (subjectId: string | null, topicId: string | null) => {
    const subj = data.choices.find((c) => c.id === subjectId);
    const topic = subj?.topics.find((t) => t.id === topicId);
    return { subject: subj?.name ?? null, topic: topic ? topic.name.split(" \u00b7 ").pop() ?? topic.name : null };
  };

  const saveSetup = async (v: FocusSetupValue) => {
    setSetupOpen(false);
    if (!session) return;
    const before = session;
    setSession({ ...before, subjectId: v.subjectId, topicId: v.topicId, ...names(v.subjectId, v.topicId) });
    const res = await updateSessionFocus(before.id, v.subjectId, v.topicId);
    if (!res.ok) {
      setSession(before);
      toaster.show({ tone: "danger", title: res.error });
    }
  };

  /** Runs the next slot. Focus needs a slot, so with none left this opens the form to add one. */
  const startNext = () => {
    if (session || nextSlot) return start(nextSlot?.id ?? "");
    setRequest({ slotId: null });
  };

  const change = async (kind: TimerChange) => {
    if (!session || busy) return;
    const before = session;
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

  // The alarm's Resume focus and +5 min press these same buttons.
  const onPress = useEffectEvent((kind: TimerChange) => void change(kind));
  useEffect(() => takeTimerControl((kind) => onPress(kind)), []);

  const stopSound = () => {
    answerBreakAlarm();
    setJustMuted(true);
  };
  useEffect(() => {
    if (!justMuted) return;
    const t = window.setTimeout(() => setJustMuted(false), MUTED_MS);
    return () => window.clearTimeout(t);
  }, [justMuted]);

  const onRestart = () => {
    if (!session || !view || busy) return;
    setConfirmRestart(true);
  };

  const onFinish = () => {
    if (!session || !view) return;
    if (isEarlyFinish(session.timer, view)) setConfirmEnd(true);
    else void finish();
  };

  // ----------------------------------------------------------------------------- render

  const { day, agenda } = data;

  // What Start would run, so the idle clock shows the length it will count down from.
  const idleSegments = nextSlot ? slotTimer(nextSlot.planItem) : [];
  const technique = session
    ? techniqueLabel(session.timer.technique, session.timer.segments)
    : "";
  const idleRemaining = idleSegments.length ? idleSegments[0].minutes * 60 : 0;
  const setupValue: FocusSetupValue = { subjectId: session?.subjectId ?? null, topicId: session?.topicId ?? null };
  /** Nothing is running and nothing is left to run. */
  const noSlots = !session && !nextSlot;
  // A session counts for the day it started on, so one running past midnight is yesterday's.
  const countsToday = !!session && localDate(new Date(session.timer.startedAt), data.timeZone) === data.today;
  const doneMinutes = day.doneMinutes + (view && countsToday ? Math.floor(view.focusSeconds / 60) : 0);

  // Timer face.
  const subject = session ? session.subject : (nextSlot?.planItem.subject ?? null);
  const topic = session ? sessionTopic : (nextSlot ? (nextSlot.planItem.topic ?? nextSlot.title) : null);
  const segment = view && view.segmentIndex >= 0 ? session?.timer.segments[view.segmentIndex] : undefined;
  const rest = session ? breakView(session.timer, clock) : null;
  const sounding = !!alarm?.until;
  // A break that is over keeps the crossed-out speaker until it is answered; otherwise it shows for a moment.
  const silenced = !sounding && !!session && !!rest?.over && !!alarm && alarm.timer === timerKey(session.id, session.timer);
  const bigSound = !!rest?.over && (sounding || silenced);
  const smallSound = !rest?.over && (sounding || justMuted);
  const onBreak = !!rest || view?.mode === "break";
  const canResume = !!rest || (!!session && !!view && canSkipBreak(session.timer, view));
  const remaining = rest ? rest.remaining : view ? view.remaining : idleRemaining;
  // A focus ring fills up; a break ring drains.
  const breakSeconds = segment ? segment.minutes * 60 : 0;
  const ringShare = rest ? 1 - rest.progress : onBreak && view ? (breakSeconds ? view.remaining / breakSeconds : 0) : view ? (segment ? 1 - view.remaining / (segment.minutes * 60) : 1) : 0;
  const faceLabel = !view ? (nextSlot?.planItem.kind === "break" ? "Ready for a break" : "Ready to focus") : rest?.over ? "Break\u2019s over" : onBreak ? "Break time" : "Focus mode";
  const breakOnly = !!session && !session.timer.segments.some((s) => s.kind === "focus") && session.timer.technique !== "stopwatch";
  const breakEnds = clockTime(
    new Date(
    rest?.over && session?.timer.pausedAt != null
      ? session.timer.pausedAt + (session.timer.breakMinutes ?? BREAK_MINUTES) * 60_000
      : clock + remaining * 1000,
    ),
    data.timeZone,
  );
  // The whole slot's focus time. A stopwatch has no planned length.
  const slotMinutes = Math.round(plannedFocusSeconds(session ? session.timer.segments : idleSegments) / 60);
  /** Ending now leaves the running slot not done. */
  const needsFullTime = !!session && !!view && !!agenda.find((a) => a.id === session.planItemId)?.planItem.mandatory && !ranFullTime(session.timer.segments, view.focusSeconds);
  const note = !session || !view
    ? ""
    : rest
      ? view.segmentIndex < 0
        ? `${formatClock(view.remaining)} of focus so far`
        : `${formatClock(view.remaining)} of focus left when you\u2019re back`
      : breakNote(session.timer, view, clock, data.timeZone);
  const runningIndex = session?.planItemId ? agenda.findIndex((a) => a.id === session.planItemId) : -1;
  const slotIndex = runningIndex >= 0 ? runningIndex : nextSlot ? agenda.indexOf(nextSlot) : -1;
  const slotLabel = noSlots ? (agenda.length ? "No slots left today" : "No slots today") : agenda.length && slotIndex >= 0 ? `Slot ${slotIndex + 1} of ${agenda.length}` : technique;

  return (
    <main id="main" className={`st-main st-today${session ? " is-running" : ""}`}>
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
          noSlots={noSlots}
          state={!session ? null : onBreak ? "break" : "focus"}
          agenda={agenda}
          runningId={session?.planItemId ?? null}
          onBreak={onBreak}
          slotSeconds={{ done: view?.focusSeconds ?? 0, planned: session ? plannedFocusSeconds(session.timer.segments) : 0 }}
          onOpenSlot={(slotId) => setRequest({ slotId })}
          onStart={() => {
            if (!busy) void startNext();
          }}
        />

        <section aria-label="Focus mode" className="st-timer-zone">
          {/* Buddy's home perch: he roams the page and comes back here, and stays while a focus slot runs. */}
          <article className={`st-card st-timer${onBreak ? " is-break" : ""}${rest?.over ? " is-over" : ""}`}>
            <div className="st-timer-head">
              {onBreak ? (
                <span className="st-break-chip">
                  <Icon name="coffee" size={14} />
                  <span>On a break</span>
                </span>
              ) : noSlots ? (
                <span className="st-chip">Focus mode</span>
              ) : (
                <button
                  type="button"
                  className="st-chip st-timer-chip"
                  aria-haspopup="dialog"
                  aria-label={`${subject ?? topic ?? "Pick a subject"}${slotMinutes > 0 ? `, ${formatMinutes(slotMinutes)} in total` : ""}. ${session ? "Change subject" : "Edit this slot"}`}
                  onClick={() => (session ? setSetupOpen(true) : setRequest({ slotId: nextSlot!.id }))}
                >
                  <span className="st-truncate">{subject ?? topic ?? "Pick a subject"}</span>
                  {slotMinutes > 0 && <span className="st-timer-total">{formatMinutes(slotMinutes)}</span>}
                </button>
              )}
              <span className="st-meta st-nowrap">{onBreak ? `${rest?.over ? "Ended" : "Ends"} at ${breakEnds}` : slotLabel}</span>
            </div>

            <div className="st-timer-body">
              {/* The button inside does the same for the keyboard. */}
              <div className={`st-ring${sounding ? " is-sounding" : ""}`} onClick={sounding ? stopSound : undefined}>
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
                <div className="st-ring-face" {...(noSlots ? {} : { role: "timer", "aria-live": "off" as const, "aria-label": `${faceLabel}, ${formatClock(remaining)}` })}>
                  {/* The alarm's off switch. A break that is over has no time left to show, so there it takes the clock's place. */}
                  {smallSound && <SoundButton off={!sounding} small onStop={stopSound} />}
                  {onBreak && !bigSound && !smallSound && <Icon name="coffee" size={20} className="st-ring-icon" />}
                  {noSlots ? (
                    <>
                      <span className="st-ring-label">{agenda.length ? "All slots done" : "Nothing planned yet"}</span>
                      <span className="st-ring-empty">Add slots to focus</span>
                    </>
                  ) : (
                    <>
                      <span className="st-ring-label">{faceLabel}</span>
                      {bigSound ? (
                        <SoundButton off={!sounding} onStop={stopSound} />
                      ) : (
                        <span className="st-ring-time">{formatClock(remaining)}</span>
                      )}
                      {!sounding && topic && !breakOnly && <span className="st-ring-topic">{onBreak && canResume ? `Next: ${topic}` : topic}</span>}
                    </>
                  )}
                  {sounding && <span className="st-ring-mute"><ClickWord /> to mute</span>}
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
                    <button type="button" className="st-tbtn st-tbtn-dark" onClick={() => void startNext()} disabled={busy}>
                      <Icon name={noSlots ? "plus" : "play"} size={16} />
                      <span>{noSlots ? "Add slot" : "Start"}</span>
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
            open={setupOpen && !!session && !onBreak}
            title={"Change what you\u2019re studying"}
            description="Switch the subject or topic. The clock keeps running."
            size="sm"
            onClose={() => setSetupOpen(false)}
          >
            <FocusSetup
              choices={data.choices}
              value={setupValue}
              onSave={(v) => void saveSetup(v)}
              onCancel={() => setSetupOpen(false)}
            />
          </Modal>
          <Dialog
            open={confirmEnd}
            title="End this session early?"
            body={view ? `${formatMinutes(Math.floor(view.focusSeconds / 60))} so far will be logged.${needsFullTime ? ` This slot is mandatory, so it won\u2019t count as done. Next time it runs its full ${formatMinutes(slotMinutes)} again.` : ""}` : undefined}
            cancelLabel="Keep going"
            confirmLabel="End session"
            tone="danger"
            onCancel={() => setConfirmEnd(false)}
            onConfirm={() => void finish()}
          />
          <Dialog
            open={confirmRestart && !!session && !onBreak}
            title="Restart this timer?"
            body={session && view ? restartWarning(Math.floor(restartLoss(session.timer, view) / 60), doneMinutes, day.goalMinutes) : undefined}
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
          onStart={(a) => void start(a.id)}
          onStartNow={session ? null : (slot) => void start(slot.id)}
          timeZone={data.timeZone}
          routine={data.routine}
          request={request}
        />
        <LiveRoom />
      </div>
    </main>
  );
}

/** What the restart question says: the time on the clock is lost to the goal, too. */
function restartWarning(lost: number, doneMinutes: number, goalMinutes: number): string {
  if (lost < 1) return "The clock starts over. Time before a restart doesn\u2019t count toward today\u2019s goal.";
  const below = doneMinutes >= goalMinutes && doneMinutes - lost < goalMinutes;
  return `The clock starts over, and the ${formatMinutes(lost)} on it won\u2019t count toward today\u2019s goal.${below ? " That puts you back under your goal." : ""}`;
}

/** The speaker in the ring: a click stops the alarm, and then it shows crossed out. */
function SoundButton({ off, small, onStop }: { off: boolean; small?: boolean; onStop: () => void }) {
  const label = off ? "Alarm sound is off" : "Turn off the alarm sound";
  return (
    <button
      type="button"
      className={`st-ring-sound${small ? " is-small" : ""}${off ? " is-off" : ""}`}
      aria-label={label}
      title={label}
      // Not `disabled`, which would drop keyboard focus the moment it is pressed.
      aria-disabled={off}
      onClick={() => !off && onStop()}
    >
      <Icon name={off ? "sound-off" : "sound"} size={small ? 18 : 36} />
    </button>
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
  noSlots,
  state,
  agenda,
  runningId,
  onBreak,
  slotSeconds,
  onOpenSlot,
  onStart,
}: {
  /** Set already, so it can't change until tomorrow. */
  goalSet: boolean;
  goalMinutes: number;
  doneMinutes: number;
  status: DaySummary["status"];
  /** Nothing left to start, so the button adds a slot instead. */
  noSlots: boolean;
  /** What the timer is doing, or null when it is free to start the next slot. */
  state: "focus" | "break" | null;
  agenda: AgendaEntry[];
  /** The slot the timer is running. */
  runningId: string | null;
  onBreak: boolean;
  /** Focus time of the running slot so far, and its whole length. */
  slotSeconds: { done: number; planned: number };
  onOpenSlot: (id: string) => void;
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
  const mandatoryLeft = agenda.filter((a) => a.planItem.mandatory && a.planItem.status !== "done").length;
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
            {/* The goal alone doesn’t keep the streak while a mandatory slot is open. */}
            {!left && mandatoryLeft > 0 && ` · finish ${mandatoryLeft === 1 ? "your mandatory slot" : `${mandatoryLeft} mandatory slots`} for today\u2019s streak`}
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
        <SlotSteps
          agenda={agenda}
          runningId={runningId}
          onBreak={onBreak}
          progress={slotSeconds.planned ? slotSeconds.done / slotSeconds.planned : 0}
          minutesLeft={Math.ceil(Math.max(0, slotSeconds.planned - slotSeconds.done) / 60)}
          onOpen={onOpenSlot}
        />
        <button type="button" className="st-goal-cta" onClick={onStart} disabled={!!state}>
          <Icon name={state === "break" ? "coffee" : noSlots ? "plus" : "play"} size={16} />
          <span>{state === "break" ? "On a break" : state ? "Slot in progress" : noSlots ? "Add slots to focus" : "Start next slot"}</span>
        </button>
      </div>
    </section>
  );
}
