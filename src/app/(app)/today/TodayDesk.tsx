"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import { PerchedBuddy } from "@/components/shell/PerchedBuddy";
import { ZoneHead } from "@/components/shell/ZoneHead";
import { useToaster } from "@/components/study-loop/Toaster";
import {
  AgendaItem,
  Button,
  DayHeader,
  Dialog,
  EmptyState,
  FocusTimer,
  Icon,
  RevisionItem,
  SubjectItem,
} from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { askForNotifications, chime, notify } from "@/lib/study-loop/alarm";
import { serverClock, useServerClock } from "@/lib/study-loop/clock";
import { relativeDay } from "@/lib/study-loop/dates";
import type { RevisionOutcome } from "@/lib/study-loop/ladder";
import type { RevisionSlip } from "@/lib/study-loop/revisions";
import {
  completeRevision,
  finishSession,
  movePlanItem,
  pauseSession,
  resumeSession,
  setPlanItemStatus,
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
import type { AgendaEntry } from "@/lib/study-loop/today";
import { FocusSetup, type FocusSetupValue } from "./FocusSetup";

/** Revisions run as one 25-minute focus block. */
const REVISION_MINUTES = 25;

interface Target extends StartSessionInput {
  subject?: string | null;
  topic?: string | null;
}

/**
 * The interactive Desk spread. The server loads everything (see loadToday); this component owns the running
 * timer and turns taps into Server Actions, with a Toast for each result.
 */
export function TodayDesk({ data }: { data: TodayData }) {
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
      chime();
      notify("Session done", "Nice work. Your time is logged.");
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
    const due = data.inbox.due[0] ?? data.inbox.overdue[0];
    if (due) return startRevision(due);
    return start({ technique: "pomodoro", segments: pomodoroPlan() });
  };

  const startBlock = (a: AgendaEntry) => {
    const p = a.planItem;
    const minutes = p.durationMinutes ?? 0;
    const segments =
      p.kind === "break"
        ? [{ kind: "break" as const, minutes: minutes || 5 }]
        : minutes
          ? customPlan(minutes)
          : pomodoroPlan();
    return start({
      technique: p.kind !== "break" && !minutes ? "pomodoro" : "custom",
      segments,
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

  // ----------------------------------------------------------------------------- plan blocks

  const blockAction = async (a: AgendaEntry, what: "done" | "skip" | "later") => {
    const id = a.planItem.id;
    if (what === "later") {
      const res = await movePlanItem(id);
      if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
      const from = res.fromDate;
      return toaster.show({
        tone: "success",
        title: "Moved to tomorrow.",
        body: a.title,
        action: from ? (
          <Button size="sm" variant="ghost" onClick={() => void movePlanItem(id, from).then(() => toaster.dismiss())}>
            Undo
          </Button>
        ) : undefined,
      });
    }
    const status = what === "done" ? "done" : "skipped";
    const res = await setPlanItemStatus(id, status);
    if (!res.ok) return toaster.show({ tone: "danger", title: res.error });
    toaster.show({
      tone: "success",
      title: what === "done" ? "Marked done." : "Skipped.",
      body: a.title,
      action: (
        <Button size="sm" variant="ghost" onClick={() => void setPlanItemStatus(id, "planned").then(() => toaster.dismiss())}>
          Undo
        </Button>
      ),
    });
  };

  // ----------------------------------------------------------------------------- render

  const { day, agenda, inbox, week } = data;

  const idleNames = setup ? names(setup.subjectId, setup.topicId) : null;
  const idleSubject = idleNames ? idleNames.subject : (nextBlock?.planItem.subject ?? inbox.due[0]?.subject);
  const idleTopic = idleNames
    ? idleNames.topic
    : nextBlock
      ? (nextBlock.planItem.topic ?? nextBlock.title)
      : inbox.due[0]?.topic;
  const idlePlan = setup ? planFor(setup) : pomodoroPlan();
  const idleTechnique = setup?.technique ?? "pomodoro";
  const technique = session
    ? techniqueLabel(session.timer.technique, session.timer.segments)
    : techniqueLabel(idleTechnique, idlePlan);
  const idleRemaining = idlePlan.length ? idlePlan[0].minutes * 60 : 0;
  const setupValue: FocusSetupValue = session
    ? { subjectId: session.subjectId, topicId: session.topicId, technique: session.timer.technique, minutes: 25 }
    : (setup ?? {
        subjectId: nextBlock?.planItem.subjectId ?? inbox.due[0]?.subjectId ?? null,
        topicId: nextBlock?.planItem.topicId ?? inbox.due[0]?.topicId ?? null,
        technique: "pomodoro",
        minutes: 25,
      });
  const segments = view?.segments ?? (session ? [] : idlePlan.map((x) => ({ ...x, state: "upcoming" as const })));
  const note = session && view ? breakNote(session.timer, view, clock, data.timeZone) : "";
  const doneMinutes = day.doneMinutes + (view ? Math.floor(view.focusSeconds / 60) : 0);

  return (
    <main id="main" className="sb-spread">
      <div className="sb-page">
        <section className="sb-zone sb-zone-day">
          <DayHeader {...day} streak={day.streak || undefined} doneMinutes={doneMinutes} />
        </section>

        <section className="sb-zone sb-zone-agenda">
          <ZoneHead
            label={agenda.length ? `Today\u2019s plan \u00b7 ${agenda.length} ${agenda.length === 1 ? "block" : "blocks"}` : "Today\u2019s plan"}
            link={{ href: "/planner", text: "Open planner" }}
          />
          {agenda.length ? (
            <ol className="sb-list">
              {agenda.map((a) => {
                const { id, planItem, ...props } = a;
                void planItem;
                const running = session?.planItemId === id;
                return (
                  <AgendaItem
                    key={id}
                    {...props}
                    status={running ? "now" : props.status}
                    note={running && view ? `In focus, ${formatMinutes(Math.ceil(view.remaining / 60))} to go` : props.note}
                    onStart={() => void startBlock(a)}
                    onComplete={() => void blockAction(a, "done")}
                    onSkip={() => void blockAction(a, "skip")}
                    onReschedule={() => void blockAction(a, "later")}
                  />
                );
              })}
            </ol>
          ) : (
            <EmptyState
              icon="calendar"
              title="Nothing planned for today"
              body="Plan a few study blocks and they line up here, with the next one ready to start."
              action={
                <Link className="sb-btn sb-btn-md sb-btn-soft" href="/planner">
                  Plan today
                </Link>
              }
            />
          )}
        </section>

        <section className="sb-zone sb-zone-progress">
          <ZoneHead label="This week" link={{ href: "/syllabus", text: "Syllabus" }} />
          <p className="sb-week">
            {week.minutes > 0 ? (
              <>
                <strong>{formatMinutes(week.minutes)}</strong> over {week.days} {week.days === 1 ? "day" : "days"}.
                {week.goalDays > 0 && ` You hit your daily goal ${week.goalDays} ${week.goalDays === 1 ? "time" : "times"}.`}
              </>
            ) : (
              <>Nothing logged this week yet. Your first session starts the count.</>
            )}
          </p>
          {week.subjects.length ? (
            <div>
              {week.subjects.map((s) => (
                <SubjectItem key={s.id} name={s.name} coverage={s.coverage} />
              ))}
            </div>
          ) : (
            <p className="sb-hint">
              <Link className="sb-link" href="/syllabus">
                Add your subjects
              </Link>{" "}
              to see how much of each you&rsquo;ve covered.
            </p>
          )}
        </section>
      </div>

      <div className="sb-spine" aria-hidden="true" />

      <div className="sb-page">
        <section className="sb-zone sb-zone-focus bd-perch">
          <PerchedBuddy mood={view?.status === "running" && view.mode === "focus" ? "focused" : "idle"} event={buddyEvent} />
          <FocusTimer
            status={session && view ? view.status : "idle"}
            mode={view?.mode ?? "focus"}
            remaining={view ? view.remaining : idleRemaining}
            technique={technique}
            subject={session ? (session.subject ?? undefined) : (idleSubject ?? undefined)}
            topic={session ? (session.topic ?? undefined) : (idleTopic ?? undefined)}
            segments={segments}
            trackLabel={view?.trackLabel ?? technique}
            breakNote={note || undefined}
            onStart={() => {
              if (busy) return;
              if (session) void togglePause();
              else void startDefault();
            }}
            onPause={() => void togglePause()}
            onFinish={onFinish}
            onSubjectClick={() => setSetupOpen((o) => !o)}
          />
          {setupOpen && (
            <FocusSetup
              choices={data.choices}
              value={setupValue}
              running={!!session}
              onSave={(v) => void saveSetup(v)}
              onCancel={() => setSetupOpen(false)}
            />
          )}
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

        <section className="sb-zone sb-zone-revision">
          <ZoneHead
            label={inbox.due.length ? `Revision \u00b7 ${inbox.due.length} due today` : "Revision"}
            link={{ href: "/revision", text: "Calendar" }}
          />
          {inbox.due.length > 0 && (
            <ul className="sb-list">
              {inbox.due.map((r) => (
                <RevisionItem key={r.id} {...r} onStart={() => void startRevision(r)} />
              ))}
            </ul>
          )}
          {inbox.overdue.length > 0 && (
            <details className="sb-disclosure sb-disclosure-danger">
              <summary>
                <Icon name="alert" size={16} />
                {inbox.overdue.length} overdue, review {inbox.overdue.length === 1 ? "this" : "these"} first
                <Icon name="chevron" size={16} />
              </summary>
              <ul className="sb-list">
                {inbox.overdue.map((r) => (
                  <RevisionItem key={r.id} {...r} onStart={() => void startRevision(r)} />
                ))}
              </ul>
            </details>
          )}
          {inbox.due.length === 0 && inbox.overdue.length === 0 ? (
            <p className="sb-hint">{inbox.emptyLine}</p>
          ) : (
            inbox.upcomingLine && <p className="sb-hint">{inbox.upcomingLine}</p>
          )}
        </section>
      </div>
    </main>
  );
}
