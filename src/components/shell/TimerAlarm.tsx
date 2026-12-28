"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Button, Toast } from "@/components/ui";
import { everySecond, notify, stopAlarm } from "@/lib/study-loop/alarm";
import { answerBreakAlarm, ringForBreak, ringingBreak, timerKey, useRingingBreak, type BreakAlarm } from "@/lib/study-loop/break-alarm";
import { serverClock } from "@/lib/study-loop/clock";
import { useSharedFocus, type SharedFocus } from "@/lib/study-loop/focus-store";
import { timerCue, type TimerCue } from "@/lib/study-loop/notices";
import { playSlotDone } from "@/lib/study-loop/slot-done";
import { pressTimer, useNextUp } from "@/lib/study-loop/timer-control";
import { BREAK_MINUTES } from "@/lib/study-loop/timer";
import "@/components/study-loop/study-loop.css";

/** A background tab waits this long, so a StudyBuddy tab the student is looking at rings first. */
const HIDDEN_TAB_WAIT_MS = 1500;

/* Today listens for the timer moving on by itself, to say so on screen. */
const cueListeners = new Set<(cue: TimerCue) => void>();
export function listenTimerCues(fn: (cue: TimerCue) => void): () => void {
  cueListeners.add(fn);
  return () => {
    cueListeners.delete(fn);
  };
}

/* Whether Buddy is on this screen and allowed to talk. He carries the alarm's buttons; without him a toast does. */
let buddies = 0;
const buddyListeners = new Set<() => void>();
const buddyChanged = () => buddyListeners.forEach((l) => l());
export function announceBuddy(): () => void {
  buddies += 1;
  buddyChanged();
  return () => {
    buddies -= 1;
    buddyChanged();
  };
}
function subscribeBuddy(fn: () => void) {
  buddyListeners.add(fn);
  return () => {
    buddyListeners.delete(fn);
  };
}
export const useBuddyTalks = (): boolean => useSyncExternalStore(subscribeBuddy, () => buddies > 0, () => true);

/**
 * Watches the open session on every screen and rings when a break ends: one the student took (however often it was
 * stretched or reset) or one in the plan. Nothing else rings. A focus slot running out plays the short completion sound
 * and sends the browser notification. Any change to the timer (Resume focus, more minutes, Finish) stops the ring.
 */
export function TimerAlarm() {
  const shared = useSharedFocus();
  const ringing = useRingingBreak();
  const buddyHere = useBuddyTalks();
  const line = useBreakOverLine(ringing);
  const [error, setError] = useState<string | null>(null);
  const last = useRef<{ focus: SharedFocus; key: string; at: number } | null>(null);

  const announce = (focus: SharedFocus, cue: TimerCue) => {
    for (const l of cueListeners) l(cue);
    if (cue.stage === "done" && focus.timer.segments.at(-1)?.kind === "focus") playSlotDone(focus.id);
    if (!cue.ring) return notify(cue.title, cue.body);
    const ring = () => {
      if (ringForBreak(focus, cue)) notify(cue.title, cue.body);
    };
    if (document.visibilityState === "visible") return ring();
    const { key } = last.current ?? { key: null };
    window.setTimeout(() => {
      // Answered in another tab meanwhile.
      if (cue.stage !== "done" && last.current?.key !== key) return;
      ring();
    }, HIDDEN_TAB_WAIT_MS);
  };

  const check = useEffectEvent(() => {
    const at = serverClock.now();
    const before = last.current;
    const key = shared && timerKey(shared.id, shared.timer);
    last.current = shared && key ? { focus: shared, key, at } : null;

    // A changed timer is an answer. A plan that ended with its break closes by itself, which is not.
    const live = ringingBreak();
    if (live && (shared ? live.timer !== key : live.after !== "done")) answerBreakAlarm();

    if (!before) return;
    if (before.key === key) {
      const cue = timerCue(before.focus.timer, before.at, at);
      if (cue) announce(before.focus, cue);
    } else if (!shared) {
      // Today can log the finished plan a moment before this check runs.
      const cue = timerCue(before.focus.timer, before.at, at);
      if (cue?.stage === "done") announce(before.focus, cue);
    }
  });
  const open = shared !== null;
  useEffect(() => check(), [shared]);
  useEffect(() => (open ? everySecond(() => check()) : undefined), [open]);

  const until = ringing?.until;
  useEffect(() => {
    if (!until) return;
    const t = window.setTimeout(answerBreakAlarm, Math.max(0, until - Date.now()));
    return () => {
      window.clearTimeout(t);
      stopAlarm();
    };
  }, [until]);

  if (error)
    return (
      <div className="sl-toasts">
        <Toast tone="danger" title={error} onClose={() => setError(null)} className="sl-toast-enter" />
      </div>
    );
  if (!ringing || buddyHere) return null;
  return (
    <div className="sl-toasts">
      <Toast
        tone="reminder"
        title={line}
        action={<BreakOverActions alarm={ringing} onError={setError} />}
        onClose={answerBreakAlarm}
        className="sl-toast-enter"
      />
    </div>
  );
}

/** What Buddy says while the alarm rings. */
export function useBreakOverLine(alarm: BreakAlarm | null): string {
  const next = useNextUp();
  if (!alarm) return "";
  if (alarm.slot) return !next ? "Break\u2019s over! Hope that felt good." : next.isBreak ? "Break\u2019s over! There\u2019s another one next." : `Break\u2019s over! Ready for ${next.title}?`;
  return breakOverLine(alarm);
}

function breakOverLine({ after, topic }: BreakAlarm): string {
  if (after === "waiting") return `Break\u2019s over! Ready to get back to ${topic ?? "it"}?`;
  if (after === "focus") return `Break\u2019s over! Focus mode is back on${topic ? ` for ${topic}` : ""}.`;
  return "Break\u2019s over, and that was the last one. Nice work!";
}

/** The alarm's buttons. Every one of them stops the sound. */
export function BreakOverActions({ alarm, onError }: { alarm: BreakAlarm; onError?: (message: string) => void }) {
  const focus = useSharedFocus();
  const next = useNextUp();
  const router = useRouter();
  const onToday = usePathname() === "/today";
  const press = async (change: "resume" | "extend") => {
    answerBreakAlarm();
    const error = focus && (await pressTimer(focus, change));
    if (error) onError?.(error);
  };
  /** A break slot is followed by another slot, which Today starts. */
  const onward = alarm.slot && (next || !onToday);
  return (
    <span className="sl-toast-actions">
      {onward && (
        <Button
          size="sm"
          icon={next?.isBreak ? "coffee" : next ? "play" : undefined}
          onClick={() => {
            answerBreakAlarm();
            if (next) void next.start();
            else router.push("/today");
          }}
        >
          {next ? (next.isBreak ? "Start break" : "Start next slot") : "Open Today"}
        </Button>
      )}
      {alarm.after === "waiting" && focus && (
        <>
          <Button size="sm" icon="play" onClick={() => void press("resume")}>
            Resume focus
          </Button>
          <Button size="sm" variant="soft" aria-label={`Add ${BREAK_MINUTES} minutes to the break`} onClick={() => void press("extend")}>
            +{BREAK_MINUTES} min
          </Button>
        </>
      )}
      <Button size="sm" variant={alarm.after === "waiting" || onward ? "ghost" : "primary"} icon="stop" onClick={answerBreakAlarm}>
        Stop alarm
      </Button>
    </span>
  );
}
