"use client";

import { useAimWords } from "@/components/shell/useAimWords";
import { cap } from "@/lib/aim-words";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { ExamStrip } from "@/components/exam/ExamStrip";
import { FloatButton } from "@/components/floating-timer/FloatButton";
import { RoamingBuddy } from "@/components/shell/RoamingBuddy";
import { listenTimerCues } from "@/components/shell/TimerAlarm";
import { OutsideNote } from "@/components/rooms/OutsideNote";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Dialog, Icon, Modal } from "@/components/ui";
import { ClickWord } from "@/components/ui/ClickWord";
import { formatClock, formatMinutes } from "@/lib/format";
import { askForNotifications, everySecond } from "@/lib/study-loop/alarm";
import { answerBreakAlarm, timerKey, useLastBreakAlarm } from "@/lib/study-loop/break-alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { floatOnStart } from "@/lib/study-loop/floating-window";
import { onFocusElsewhere, publishFocus } from "@/lib/study-loop/focus-store";
import { clockTime, localDate, relativeDay } from "@/lib/study-loop/dates";
import type { TimerCue } from "@/lib/study-loop/notices";
import { onPlanDay } from "@/lib/study-loop/plan-request";
import { reach } from "@/lib/study-loop/reach";
import { showDay } from "@/lib/study-loop/show-day";
import { playSlotDone } from "@/lib/study-loop/slot-done";
import { offerNextUp, soundOf, takeTimerControl } from "@/lib/study-loop/timer-control";
import { playTimerSound, wakeTimerSounds } from "@/lib/study-loop/timer-sounds";
import {
  changeSessionTimer,
  completeRevision,
  extendSlot,
  finishSession,
  startSession,
  updateSessionFocus,
} from "@/lib/study-loop/server/actions";
import type { TodayData } from "@/lib/study-loop/server/queries";
import { sessionAbout, sharedFocus, type OpenSession } from "@/lib/study-loop/session";
import {
  BREAK_MINUTES,
  LONG_BREAK_MINUTES,
  breakNote,
  breakView,
  canSkipBreak,
  changeTimer,
  computeTimer,
  elapsedMs,
  isBreakLength,
  isBreakSlot,
  isEarlyFinish,
  plannedFocusSeconds,
  ranFullTime,
  MAX_BREAK_MINUTES,
  restartLoss,
  slotTimer,
  techniqueLabel,
  type TimerChange,
} from "@/lib/study-loop/timer";
import { dayBegun, minutesToGo, studiedToday } from "@/lib/study-loop/streak";
import { useStreak } from "@/lib/study-loop/streak-store";
import { afterBreak, type AgendaEntry } from "@/lib/study-loop/today";
import { FocusSetup, type FocusSetupValue } from "./FocusSetup";
import { LiveRoom } from "./LiveRoom";
import { Schedule, type OpenRequest } from "./Schedule";
import { SlotSteps } from "./SlotSteps";
import "./today-studio.css";
import "./plan-forms.css";

/** Another tab's change is read again after this long, so the server has it by then. */
const ELSEWHERE_MS = 1000;
/** Away from the tab for this long, the timer may have moved on another device. */
const AWAY_MS = 60_000;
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
  const w = useAimWords();
  const [session, setSession] = useState<OpenSession | null>(data.openSession);
  const [busy, setBusy] = useState(false);
  /** The slot that was just finished, which can still be made longer from the timer. */
  const [justDone, setJustDone] = useState<{ id: string; title: string; day: string } | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [request, setRequest] = useState<OpenRequest | null>(null);
  /** The sound was just turned off from the ring. */
  const [justMuted, setJustMuted] = useState(false);
  const [buddyEvent, setBuddyEvent] = useState<BuddyEvent | null>(null);
  const eventId = useRef(0);
  const finishing = useRef(false);
  const starting = useRef(false);
  /** When the timer last tried to finish on its own, so a failed save is retried calmly, not every second. */
  const autoFinish = useRef<{ id: string; at: number } | null>(null);

  const emit = useCallback((type: BuddyEvent["type"], say?: string) => {
    eventId.current += 1;
    setBuddyEvent({ type, id: eventId.current, say });
  }, []);

  // Follow the server's view of the open session whenever the page re-renders with new data
  // (adjusting state during render rather than in an effect).
  const serverKey = data.openSession
    ? JSON.stringify(data.openSession)
    : "none";
  const [seenKey, setSeenKey] = useState(serverKey);
  if (seenKey !== serverKey) {
    setSeenKey(serverKey);
    setSession(data.openSession);
  }
  useEffect(() => serverClock.sync(data.serverNow), [data.serverNow]);

  // The timer can be started, paused or finished in another tab or on another device. This one catches up when it does.
  useEffect(() => {
    let timer: number | undefined;
    let hiddenAt: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    const stop = onFocusElsewhere(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => router.refresh(), ELSEWHERE_MS);
    });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else {
        if (hiddenAt !== null && Date.now() - hiddenAt > AWAY_MS) router.refresh();
        hiddenAt = null;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  const alarm = useLastBreakAlarm();
  const tick = useServerClock();
  const clock = tick ?? data.serverNow;
  const view = session ? computeTimer(session.timer, clock) : null;
  /** What the session is about: its topic, or the name of its slot. */
  const sessionTopic = session ? sessionAbout(session) : null;
  // Other screens follow this session, so Buddy stays strict there and the alarm still rings.
  useEffect(() => publishFocus(session && sharedFocus(session)), [session]);

  // ----------------------------------------------------------------------------- finishing

  const askOutcome = useCallback(
    (revisionId: string, ended: OpenSession) => {
      const topic = ended.topic ?? `This ${w.topic.one}`;
      /** Either answer marks the revision done. Add revision then opens the Revision page's form with this topic picked. */
      const record = async (addMore: boolean) => {
        toaster.dismiss();
        const res = await reach(completeRevision(revisionId, "got_it"));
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
          title: `${topic} ${w.review.done}.`,
          body:
            res.nextDueOn && res.nextRound
              ? `${cap(w.review.one)} ${res.nextRound} of ${res.totalRounds} is ${relativeDay(res.nextDueOn, data.today)}.`
              : `That was the last of ${res.totalRounds} ${w.review.many}.`,
        });
      };
      toaster.show({
        tone: "reminder",
        title: `How did ${topic} go?`,
        body: `Either answer marks this ${w.review.one} done.`,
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
    [toaster, router, data.today, w],
  );

  /** The session is over already: another tab or device finished it. */
  const leaveEnded = useCallback(() => {
    setSession(null);
    router.refresh();
  }, [router]);

  /** `ranOut`: the timer got to its end by itself. Resolves to an error message, already shown here, or null. */
  const finish = useCallback(async (ranOut = false): Promise<string | null> => {
    if (!session || finishing.current) return null;
    finishing.current = true;
    setConfirmEnd(false);
    setConfirmRestart(false);
    setBusy(true);
    const ended = session;
    const res = await reach(finishSession(ended.id, ranOut));
    setBusy(false);
    finishing.current = false;
    if (!res.ok && res.ended) {
      leaveEnded();
      // On its own that is no news: the tab that finished it said so.
      if (!ranOut) toaster.show({ tone: "info", title: "This session was already finished somewhere else." });
      return null;
    }
    if (!res.ok) {
      // This tab may have missed a break or a restart, so it reads the timer again.
      if (ranOut) router.refresh();
      toaster.show({ tone: "danger", title: res.error });
      return res.error;
    }
    setSession(null);
    if (isBreakSlot(ended.timer)) {
      // When it ran out, the alarm says so and offers the next slot.
      if (ranOut) return null;
      playTimerSound("stop");
      emit("back", res.unfinished ? "Not now? It\u2019s still on your schedule." : "Rested? Ready when you are.");
      toaster.show(
        res.unfinished
          ? { tone: "info", title: "Break not taken yet.", body: `${res.unfinished} ran for less than a minute, so it stays on your schedule.` }
          : { tone: "success", title: "Break done." },
      );
      return null;
    }
    const slotId = ended.planItemId;
    if (res.slotDone && slotId)
      setJustDone({ id: slotId, title: data.agenda.find((a) => a.id === slotId)?.title ?? ended.subject ?? "This slot", day: data.today });
    // A slot that ends with a break has the break's alarm instead.
    if (res.slotDone && ended.timer.segments.at(-1)?.kind === "focus") playSlotDone(ended.id);
    if (!res.slotDone) playTimerSound("stop");
    const minutes = Math.floor(res.focusSeconds / 60);
    emit("session-done", minutes ? `Session done. ${formatMinutes(minutes)} logged.` : undefined);
    if (res.unfinished) {
      toaster.show({
        tone: "info",
        title: minutes ? `${formatMinutes(minutes)} logged. Slot not done yet.` : "Slot not done yet.",
        body: minutes ? `${res.unfinished} is mandatory, so it needs its full time.` : `${res.unfinished} ran for less than a minute, so it stays on your schedule.`,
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
    return null;
  }, [session, toaster, router, emit, askOutcome, leaveEnded, data.agenda, data.today]);

  // The plan has run out: log it. The alarm itself belongs to the shell's TimerAlarm, which rings on every screen.
  const onTick = useEffectEvent(() => {
    if (!session) return;
    const at = serverClock.now();
    if (session.timer.pausedAt != null || !computeTimer(session.timer, at).finished) return;
    if (autoFinish.current?.id === session.id && at - autoFinish.current.at < AUTO_FINISH_RETRY_MS) return;
    autoFinish.current = { id: session.id, at };
    void finish(true);
  });
  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    return everySecond(() => onTick());
  }, [sessionId]);

  // A planned break starts without a sound: a toast and Buddy say so.
  const onCue = useEffectEvent((cue: TimerCue) => {
    if (cue.stage !== "break") return;
    playTimerSound("break");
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

  /** Resolves to an error message, already shown here, or null. */
  const start = useCallback(
    async (planItemId: string): Promise<string | null> => {
      if (session) {
        toaster.show({ tone: "info", title: "A session is already running.", body: "Finish it first, then start the next one." });
        return null;
      }
      // A second click before the first one is through.
      if (starting.current) return null;
      starting.current = true;
      // Before anything is waited for: a browser only opens the window straight from the click.
      floatOnStart();
      askForNotifications();
      wakeTimerSounds();
      setBusy(true);
      const res = await reach(startSession(planItemId));
      setBusy(false);
      starting.current = false;
      if (!res.ok) {
        toaster.show({ tone: "danger", title: res.error });
        return res.error;
      }
      serverClock.sync(res.serverNow);
      setSession(res.session);
      setJustDone(null);
      const isBreak = isBreakSlot(res.session.timer);
      playTimerSound(isBreak ? "break" : "start");
      emit(isBreak ? "break" : "session-start", isBreak ? "Break time. Look away from the screen for a bit." : undefined);
      return null;
    },
    [session, toaster, emit],
  );

  /** Keeps going on the slot that was just finished, for `minutes` more. */
  const extend = async (minutes: number) => {
    if (!justDone || session || busy) return;
    floatOnStart();
    wakeTimerSounds();
    setBusy(true);
    const res = await reach(extendSlot(justDone.id, minutes));
    setBusy(false);
    if (!res.ok) {
      toaster.show({ tone: "danger", title: res.error });
      setJustDone(null);
      return;
    }
    serverClock.sync(res.serverNow);
    setSession(res.session);
    setJustDone(null);
    playTimerSound("start");
    toaster.show({ tone: "success", title: `${formatMinutes(minutes)} more on ${justDone.title}.`, body: "The slot is that much longer now." });
    emit("session-start");
  };

  const nextSlot = data.agenda.find((a) => a.status === "next");
  const nextIsBreak = nextSlot?.kind === "break";
  /** The study slot after a break that is up next: starting it skips the break. */
  const pastBreak = session ? undefined : afterBreak(data.agenda);
  // The alarm at the end of a break slot offers the next one.
  const startOffered = useEffectEvent((id: string) => start(id));
  const offered = session || busy ? undefined : nextSlot;
  const offeredId = offered?.id;
  const offeredTitle = offered?.title ?? "";
  useEffect(
    () => (offeredId ? offerNextUp({ title: offeredTitle, isBreak: nextIsBreak, start: () => startOffered(offeredId) }) : undefined),
    [offeredId, offeredTitle, nextIsBreak],
  );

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
    const res = await reach(updateSessionFocus(before.id, v.subjectId, v.topicId));
    if (!res.ok) {
      if (res.ended) leaveEnded();
      else setSession(before);
      toaster.show({ tone: res.ended ? "info" : "danger", title: res.error });
    }
  };

  // "Plan tomorrow" on Buddy's snapshot of the day.
  useEffect(() => onPlanDay((day) => setRequest({ slotId: null, day })), []);

  /** Runs the next slot. Focus needs a slot, so with none left this opens the form to add one. */
  const startNext = () => {
    if (session || nextSlot) return start(nextSlot?.id ?? "");
    setRequest({ slotId: null });
  };

  /** Resolves to an error message, already shown here, or null. */
  const change = async (kind: TimerChange): Promise<string | null> => {
    if (!session || busy) return null;
    const before = session;
    setConfirmRestart(false);
    playTimerSound(soundOf(kind));
    setSession({ ...before, timer: changeTimer(before.timer, kind, serverClock.now()) });
    setBusy(true);
    const res = await reach(changeSessionTimer(before.id, kind));
    setBusy(false);
    if (!res.ok) {
      if (res.ended) leaveEnded();
      else setSession(before);
      toaster.show({ tone: res.ended ? "info" : "danger", title: res.error });
      return res.error;
    }
    serverClock.sync(res.serverNow);
    setSession((s) => (s && s.id === before.id ? { ...s, timer: res.timer } : s));
    if (kind === "break") emit("break");
    if (kind === "resume") {
      toaster.dismiss();
      emit("back");
    }
    return null;
  };

  // The alarm's Resume focus and +5 min, and the floating timer, press these same buttons.
  const onPress = useEffectEvent((kind: TimerChange) => change(kind));
  const onEnd = useEffectEvent((ranOut: boolean) => finish(ranOut));
  useEffect(() => takeTimerControl({ change: (kind) => onPress(kind), finish: (ranOut) => onEnd(ranOut) }), []);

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
  /** After a slot is finished the timer offers more time on it, until something else starts or the day turns. */
  const extendable = !session && justDone?.day === data.today && data.agenda.some((a) => a.id === justDone.id && a.planItem.status === "done") ? justDone : null;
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
  const breakOnly = !!session && isBreakSlot(session.timer);
  const onBreak = !!rest || view?.mode === "break" || breakOnly;
  const canResume = !!rest || (!!session && !!view && canSkipBreak(session.timer, view));
  const remaining = rest ? rest.remaining : view ? view.remaining : idleRemaining;
  // A focus ring fills up; a break ring drains.
  const breakSeconds = segment ? segment.minutes * 60 : 0;
  const ringShare = rest ? 1 - rest.progress : onBreak && view ? (breakSeconds ? view.remaining / breakSeconds : 0) : view ? (segment ? 1 - view.remaining / (segment.minutes * 60) : 1) : 0;
  const faceLabel = !view ? (nextSlot?.planItem.kind === "break" ? "Ready for a break" : "Ready to focus") : rest?.over ? "Break\u2019s over" : onBreak ? "Break time" : "Focus mode";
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
  // A slot started before midnight is on yesterday's plan by now.
  const runningItem = session ? [...agenda, ...data.yesterday].find((a) => a.id === session.planItemId)?.planItem : undefined;
  const endsEarly = !!session && !!view && runningItem?.status === "planned" && !ranFullTime(session.timer.segments, view.focusSeconds);
  /** Stopped within its first minute, a slot stays open: that was a slip. A mandatory one always needs its full time. */
  const slip = endsEarly && view.focusSeconds < 60;
  const needsFullTime = endsEarly && !!runningItem?.mandatory;
  const note = !session || !view
    ? ""
    : rest
      ? view.segmentIndex < 0
        ? `${formatClock(view.remaining)} of focus so far`
        : `${formatClock(view.remaining)} of focus left when you\u2019re back`
      : breakNote(session.timer, view, clock, data.timeZone);
  const runningIndex = session?.planItemId ? agenda.findIndex((a) => a.id === session.planItemId) : -1;
  const slotIndex = runningIndex >= 0 ? runningIndex : nextSlot ? agenda.indexOf(nextSlot) : -1;
  // Breaks take no number.
  const studySlots = agenda.filter((a) => a.kind !== "break");
  const slotNumber = slotIndex >= 0 ? studySlots.indexOf(agenda[slotIndex]) + 1 : 0;
  const slotLabel = noSlots ? (agenda.length ? "No slots left today" : "No slots today") : slotNumber ? `Slot ${slotNumber} of ${studySlots.length}` : !session && nextIsBreak ? "Up next" : technique;

  return (
    <main id="main" className={`st-main st-today${session ? " is-running" : ""}`}>
      <h1 className="sr-only">Today</h1>
      {/* While focus runs his post is beside the timer's buttons; otherwise the timer card's top edge. */}
      <RoamingBuddy
        mood={view?.status === "running" && view.mode === "focus" ? "focused" : "idle"}
        event={buddyEvent}
        home=".st-actions-buddy"
      />
      <ExamStrip {...data.exam} />
      <div className="st-today-top">
        <GoalCard
          goalMinutes={day.goalMinutes}
          doneMinutes={doneMinutes}
          seeDay={!session && day.goalMinutes > 0 && day.doneMinutes >= day.goalMinutes}
          noSlots={noSlots}
          nextIsBreak={nextIsBreak}
          state={!session ? null : onBreak ? "break" : "focus"}
          agenda={agenda}
          runningId={session?.planItemId ?? null}
          slotSeconds={breakOnly && session ? { done: elapsedMs(session.timer, clock) / 1000, planned: session.timer.segments.reduce((n, s) => n + s.minutes * 60, 0) } : { done: view?.focusSeconds ?? 0, planned: session ? plannedFocusSeconds(session.timer.segments) : 0 }}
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
                  aria-label={`${subject ?? topic ?? `Pick ${w.subject.a} ${w.subject.one}`}${slotMinutes > 0 ? `, ${formatMinutes(slotMinutes)} in total` : ""}. ${session ? `Change ${w.subject.one}` : "Edit this slot"}`}
                  onClick={() => (session ? setSetupOpen(true) : setRequest({ slotId: nextSlot!.id }))}
                >
                  <span className="st-truncate">{subject ?? topic ?? `Pick ${w.subject.a} ${w.subject.one}`}</span>
                  {slotMinutes > 0 && <span className="st-timer-total">{formatMinutes(slotMinutes)}</span>}
                </button>
              )}
              <span className="st-timer-head-end">
                <span className="st-meta st-nowrap">{onBreak ? `${rest?.over ? "Ended" : "Ends"} at ${breakEnds}` : slotLabel}</span>
                {session && <FloatButton />}
              </span>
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

              {breakOnly ? (
                // A break slot: end it or stretch it, nothing else to decide.
                <div className="st-timer-actions" role="group" aria-label="Break controls">
                  <div className="st-actions-buddy" aria-hidden="true" />
                  <button type="button" className="st-tbtn st-tbtn-break" onClick={() => void finish()} disabled={busy}>
                    <Icon name="check" size={16} />
                    <span>End break</span>
                  </button>
                  <button type="button" className="st-tbtn st-tbtn-rest" aria-label={`Add ${BREAK_MINUTES} minutes to the break`} onClick={() => void change("extend")} disabled={busy}>
                    <Icon name="plus" size={16} />
                    <span>{BREAK_MINUTES} min</span>
                  </button>
                </div>
              ) : onBreak ? (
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
                      <span>Finish session</span>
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
              ) : !session && nextIsBreak ? (
                // A break slot is up next: take it, skip it, or stay a little longer on what was just finished.
                <div className="st-timer-actions">
                  <div className="st-actions-buddy" aria-hidden="true" />
                  <button type="button" className="st-tbtn st-tbtn-dark" onClick={() => void startNext()} disabled={busy}>
                    <Icon name="coffee" size={16} />
                    <span>Start break</span>
                  </button>
                  {pastBreak && (
                    <button type="button" className="st-tbtn st-tbtn-soft" onClick={() => void start(pastBreak.id)} disabled={busy} title={`Start ${pastBreak.title} without the break`}>
                      <Icon name="skip" size={16} />
                      <span className="st-semibold">Skip break</span>
                    </button>
                  )}
                  {extendable && (
                    <button type="button" className="st-tbtn st-tbtn-finish st-study-more" onClick={() => void extend(EXTEND_MINUTES)} disabled={busy} aria-label={`Study ${extendable.title} for ${EXTEND_MINUTES} more minutes first`}>
                      <Icon name="plus" size={16} />
                      <span className="st-semibold">Study {EXTEND_MINUTES} more</span>
                    </button>
                  )}
                </div>
              ) : extendable ? (
                <div className="st-break-actions st-extend-actions" role="group" aria-label={`Keep going on ${extendable.title}`}>
                  <div className="st-actions-buddy" aria-hidden="true" />
                  <p className="st-extend-label">
                    Extend <strong>{extendable.title}</strong>?
                  </p>
                  <button type="button" className="st-tbtn st-tbtn-soft" aria-label={`Add ${EXTEND_MINUTES} minutes to ${extendable.title}`} onClick={() => void extend(EXTEND_MINUTES)} disabled={busy}>
                    +{EXTEND_MINUTES} min
                  </button>
                  <button type="button" className="st-tbtn st-tbtn-soft" aria-label={`Add ${LONG_EXTEND_MINUTES} minutes to ${extendable.title}`} onClick={() => void extend(LONG_EXTEND_MINUTES)} disabled={busy}>
                    +{LONG_EXTEND_MINUTES} min
                  </button>
                  <ExtraLength busy={busy} onSet={(m) => void extend(m)} />
                  <div className="st-extend-or" aria-hidden="true">
                    <span>OR</span>
                  </div>
                  <button type="button" className="st-tbtn st-tbtn-dark is-wide" onClick={() => void startNext()} disabled={busy}>
                    <Icon name={noSlots ? "plus" : "play"} size={16} />
                    <span>{noSlots ? "Add slot" : "Start next slot"}</span>
                  </button>
                </div>
              ) : (
                <div className="st-timer-actions">
                  <div className="st-actions-buddy" aria-hidden="true" />
                  {session ? (
                    <>
                      <button type="button" className="st-tbtn st-tbtn-dark" onClick={onRestart} disabled={busy}>
                        <Icon name="restart" size={16} />
                        <span>Restart</span>
                      </button>
                      <button type="button" className="st-tbtn st-tbtn-soft" onClick={() => void change("break")} disabled={busy}>
                        <Icon name="coffee" size={16} />
                        <span className="st-semibold">Break</span>
                      </button>
                      <button type="button" className="st-tbtn st-tbtn-finish" onClick={onFinish} disabled={busy}>
                        <Icon name="stop" size={16} />
                        <span className="st-semibold">Finish</span>
                      </button>
                    </>
                  ) : (
                    // Nothing is running, so there is nothing to pause or finish.
                    <button type="button" className="st-tbtn st-tbtn-dark" onClick={() => void startNext()} disabled={busy}>
                      <Icon name={noSlots ? "plus" : "play"} size={16} />
                      <span>{noSlots ? "Add slot" : "Start"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {note && (
              <div className="st-timer-note">
                <span className="st-meta">{note}</span>
              </div>
            )}
            {session && <OutsideNote />}
          </article>
          <Modal
            open={setupOpen && !!session && !onBreak}
            title={`Change what you\u2019re on`}
            description={`Switch the ${w.subject.one} or ${w.topic.one}. The clock keeps running.`}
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
            body={view ? `${slip ? `That\u2019s less than a minute.${needsFullTime ? "" : " The slot stays on your schedule, so you can start it again."}` : `${formatMinutes(Math.floor(view.focusSeconds / 60))} so far will be logged.`}${needsFullTime ? ` This slot is mandatory, so it won\u2019t count as done. Next time it runs its full ${formatMinutes(slotMinutes)} again.` : ""}` : undefined}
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
          yesterday={data.yesterday}
          ahead={data.ahead}
          choices={data.choices}
          runningId={session?.planItemId ?? null}
          minutesLeft={view ? Math.ceil(((rest?.remaining ?? 0) + view.remaining) / 60) : 0}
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

/** Minutes the quick buttons add to a slot that was just finished. */
const EXTEND_MINUTES = 5;
const LONG_EXTEND_MINUTES = 10;
const MAX_EXTRA_MINUTES = 120;

/** Type how many more minutes to spend on a slot that was just finished. */
function ExtraLength({ busy, onSet }: { busy: boolean; onSet: (minutes: number) => void }) {
  const [text, setText] = useState("15");
  const minutes = text.trim() === "" ? NaN : Number(text);
  const ok = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_EXTRA_MINUTES;
  return (
    <form
      className="st-break-set st-extend-set"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) onSet(minutes);
      }}
    >
      <label className="st-break-field">
        <span className="sr-only">Extra focus minutes, 1 to {MAX_EXTRA_MINUTES}</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_EXTRA_MINUTES}
          step={1}
          value={text}
          aria-invalid={!ok}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
        />
        <span aria-hidden="true">min</span>
      </label>
      <button type="submit" aria-label="Add these minutes to the slot" disabled={!ok || busy}>
        Set
      </button>
    </form>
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

function GoalCard({
  goalMinutes,
  doneMinutes,
  seeDay,
  noSlots,
  nextIsBreak,
  state,
  agenda,
  runningId,
  slotSeconds,
  onOpenSlot,
  onStart,
}: {
  /** From the welcome questions or Settings. Locked here: it changes in Settings, and only until the day has begun. */
  goalMinutes: number;
  doneMinutes: number;
  /** The goal is reached and the timer is free, so Buddy's snapshot of the day can be opened again. */
  seeDay: boolean;
  /** Nothing left to start, so the button adds a slot instead. */
  noSlots: boolean;
  /** The slot up next is a break. */
  nextIsBreak: boolean;
  /** What the timer is doing, or null when it is free to start the next slot. */
  state: "focus" | "break" | null;
  agenda: AgendaEntry[];
  /** The slot the timer is running. */
  runningId: string | null;
  /** Focus time of the running slot so far, and its whole length. */
  slotSeconds: { done: number; planned: number };
  onOpenSlot: (id: string) => void;
  onStart: () => void;
}) {
  const goal = Math.max(0, goalMinutes);
  const share = goal ? Math.min(1, doneMinutes / goal) : 1;
  const left = Math.max(0, goal - doneMinutes);
  const read = useStreak();
  const now = useServerClock();
  // Only on a day with no slots planned: with slots, the schedule says what to do next.
  const streakLeft = !agenda.length && read && now !== null ? minutesToGo(read.streak, studiedToday(read.streak, read.at, now)) : null;
  // With a streak that follows the goal, today's can only change until it is started.
  const follows = read?.streak.mode === "goal";
  const begun = !!read && (doneMinutes > 0 || state === "focus" || dayBegun(read.streak));
  return (
    <section aria-label={"Today\u2019s goal"} className="st-goal">
      <div className="st-goal-head">
        <span className="st-goal-kicker">Today&rsquo;s Goal</span>
        <Link href="/analysis" className="st-goal-analysis">
          <Icon name="chart-column" size={14} />
          Analysis
        </Link>
      </div>

      <div className="st-goal-metric">
        <div className="st-goal-numbers">
          <div className="st-goal-done">{formatMinutes(doneMinutes).replace(/^(\d+) min$/, "$1m")}</div>
          <span className="st-goal-sub">
            of {formatMinutes(goal)} daily target · {left ? `${formatMinutes(left)} left` : "goal met"}
          </span>
          {seeDay ? (
            <button type="button" className="st-goal-locked st-goal-settings" aria-haspopup="dialog" onClick={showDay}>
              <Icon name="camera" size={12} />
              See your day
            </button>
          ) : (
            <Link href="/settings#goal" className="st-goal-locked st-goal-settings" title={!follows ? "Change your daily goal in Settings" : begun ? "You\u2019ve started today, so a new goal starts tomorrow" : "Once you start studying, a new goal starts tomorrow"}>
              <Icon name={follows && !begun ? "settings" : "lock"} size={12} />
              {!follows ? "Change in Settings" : begun ? "Locked until tomorrow" : "Change before you start"}
            </Link>
          )}
          {/* Room time counts here too, so this can be done before the goal has moved. */}
          {streakLeft !== null && (
            <span className="st-goal-streak">
              <Icon name="flame" size={14} />
              {streakLeft ? `${formatMinutes(streakLeft)} to go for today\u2019s streak` : "Today\u2019s streak is safe"}
            </span>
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


      <div className="st-goal-foot">
        <SlotSteps
          agenda={agenda}
          runningId={runningId}
          progress={slotSeconds.planned ? slotSeconds.done / slotSeconds.planned : 0}
          onOpen={onOpenSlot}
        />
        <button type="button" className="st-goal-cta" onClick={onStart} disabled={!!state}>
          <Icon name={state === "break" || (!state && nextIsBreak) ? "coffee" : noSlots ? "plus" : "play"} size={16} />
          <span>{state === "break" ? "On a break" : state ? "Slot in progress" : noSlots ? "Add slot" : nextIsBreak ? "Start break" : "Start next slot"}</span>
        </button>
      </div>
    </section>
  );
}
