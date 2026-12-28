"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { Buddy, type BuddyAction, type BuddyMood } from "@/components/buddy/Buddy";
import { Icon, type IconName } from "@/components/ui/Icon";
import { formatClock, formatMinutes } from "@/lib/format";
import { useSettings } from "@/lib/preferences/settings";
import { useBuddyPreference } from "@/lib/preferences/store";
import { everySecond } from "@/lib/study-loop/alarm";
import { answerBreakAlarm, useRingingBreak } from "@/lib/study-loop/break-alarm";
import { serverClock } from "@/lib/study-loop/clock";
import { endWarning, floatView, loggedMinutes, tabTitle, type FloatPhase } from "@/lib/study-loop/floating";
import { closeFloatingTimer, floatAgain, setFloatingSession, useFloatingWindow } from "@/lib/study-loop/floating-window";
import { useSharedFocus, type SharedFocus } from "@/lib/study-loop/focus-store";
import { BREAK_MINUTES, isBreakSlot, type TimerChange } from "@/lib/study-loop/timer";
import { finishTimer, pressTimer, useNextUp } from "@/lib/study-loop/timer-control";
import { BUDDY_BREAK_ACTS, FLOAT_BEATS, type FloatBeat } from "./float-lines";
import "./floating-timer.css";

/** With no slot left to start, the window goes away by itself after this long. */
const LEAVE_MS = 30_000;
/** A window that opened for a timer that then didn't start. */
const NOTHING_MS = 12_000;
const LINE_MS = 6000;
const BREAK_ACT_MS = 15_000;

/**
 * The timer over other sites (lib/study-loop/floating-window.ts opens the window), and the time in the tab's name for
 * browsers without such windows. In the shell, so it stays while the student moves between screens.
 */
export function FloatingTimer() {
  const shared = useSharedFocus();
  const win = useFloatingWindow();
  const id = shared?.id ?? null;

  useEffect(() => setFloatingSession(id), [id]);
  // Leaving the signed-in screens takes the window along.
  useEffect(() => () => closeFloatingTimer(), []);
  // Not from a field: the student is about to type there. Not from the timer card: its button is the switch for this.
  useEffect(() => {
    if (!id) return;
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && !e.target.closest("input, textarea, select, [contenteditable], .st-float")) void floatAgain();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [id]);

  useEffect(() => {
    if (!shared) return;
    let own = "";
    let before = document.title;
    const show = () => {
      // Another screen brought its own name along.
      if (document.title !== own) before = document.title;
      own = tabTitle(shared, serverClock.now());
      document.title = own;
    };
    show();
    const stop = everySecond(show);
    return () => {
      stop();
      if (document.title === own) document.title = before;
    };
  }, [shared]);

  return win && createPortal(<Widget win={win} shared={shared} />, win.document.body);
}

type Phase = FloatPhase | "starting" | "ended";
interface Ended {
  breakSlot: boolean;
  minutes: number;
  mandatory: boolean;
}

/** `win` keeps the time and Buddy's beats: the page's own timers run slow while its tab is in the background. */
function Widget({ win, shared }: { win: Window; shared: SharedFocus | null }) {
  const router = useRouter();
  const onToday = usePathname() === "/today";
  const ringing = useRingingBreak();
  const next = useNextUp();
  const [{ floatingOpacity }] = useSettings();
  const [now, setNow] = useState(() => serverClock.now());
  const [seen, setSeen] = useState(shared);
  const [ended, setEnded] = useState<Ended | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const view = shared && floatView(shared, now);
  const phase: Phase = view?.phase ?? (ended ? "ended" : "starting");
  /** The last two moments, so Buddy knows where focus came back from. */
  const moment = ask ? "ask" : phase;
  const [moments, setMoments] = useState<[now: Phase | "ask", before: Phase | "ask" | null]>([moment, null]);
  if (moments[0] !== moment) setMoments([moment, moments[0]]);

  if (shared !== seen) {
    setSeen(shared);
    setAsk(false);
    if (shared) setEnded(null);
    else if (seen) setEnded({ breakSlot: isBreakSlot(seen.timer), minutes: loggedMinutes(seen, now), mandatory: !!seen.mandatory && floatView(seen, now).phase !== "done" });
  }

  useEffect(() => {
    // Twice a second, so no second is skipped. The same second doesn't draw again.
    const t = win.setInterval(() => setNow(Math.floor(serverClock.now() / 1000) * 1000), 500);
    return () => win.clearInterval(t);
  }, [win]);

  const waits = phase === "starting" ? NOTHING_MS : phase === "ended" && !next && !ringing ? LEAVE_MS : null;
  useEffect(() => {
    if (waits === null) return;
    const t = win.setTimeout(() => closeFloatingTimer(), waits);
    return () => win.clearTimeout(t);
  }, [win, waits]);

  const act = async (run: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    setAsk(false);
    setError(null);
    setError(await run());
    setBusy(false);
  };
  const press = (change: TimerChange) =>
    act(() => {
      answerBreakAlarm();
      return pressTimer(shared!, change, { repeat: true });
    });
  const finish = () => {
    if (view?.phase === "focus" && view.early && !ask) return setAsk(true);
    void act(() => finishTimer(shared!, view?.phase === "done"));
  };
  const openApp = () => {
    if (!onToday) router.push("/today");
    // Allowed from a click in here. The window stays.
    window.focus();
  };

  const rest = phase === "break" || phase === "over" || ((phase === "done" || phase === "ended") && (view?.breakSlot ?? ended?.breakSlot));
  const beat: FloatBeat = error
    ? FLOAT_BEATS.error
    : ask
      ? FLOAT_BEATS.ask
      : phase === "ended"
        ? ended?.breakSlot
          ? ringing
            ? FLOAT_BEATS.over
            : FLOAT_BEATS.rested
          : ended?.mandatory
            ? FLOAT_BEATS.unfinished
            : ended?.minutes
              ? FLOAT_BEATS.logged
              : FLOAT_BEATS.slip
        : phase === "done" && view?.breakSlot
          ? FLOAT_BEATS.over
          : phase === "focus" && moments[1] === "ask"
            ? FLOAT_BEATS.goOn
            : phase === "focus" && (moments[1] === "break" || moments[1] === "over")
              ? FLOAT_BEATS.back
              : FLOAT_BEATS[phase];

  const title =
    phase === "starting" || (phase === "ended" && busy && !next)
      ? "Starting\u2026"
      : phase === "ended"
        ? ended?.breakSlot
          ? ringing
            ? "Break\u2019s over"
            : "Break done"
          : ended?.minutes
            ? `${formatMinutes(ended.minutes)} logged`
            : "Stopped"
        : null;
  const about =
    phase === "ended"
      ? next
        ? `Up next: ${next.title}`
        : null
      : shared?.topic && !view?.breakSlot
        ? phase === "break" || phase === "over"
          ? `Next: ${shared.topic}`
          : shared.topic
        : null;

  // Faded only while nothing is asked of the student. Pointing at it brings it back in full.
  const faded = floatingOpacity < 1 && (phase === "focus" || phase === "break") && !ask && !error && !ringing;

  return (
    <main
      className={`ft${rest ? " is-rest" : ""}${ringing || phase === "over" ? " is-calling" : ""}${faded ? " is-faded" : ""}`}
      style={{ "--ft-opacity": floatingOpacity } as React.CSSProperties}
    >
      <div className="ft-row">
        <FloatingBuddy win={win} beat={beat} strict={phase === "focus" && !ask && !error}>
          {(line) =>
            ask && shared && view ? (
              <div className="ft-ask" role="alertdialog" aria-label="End early?">
                <p>{endWarning(shared, view)}</p>
                <div className="ft-answers">
                  <button type="button" className="ft-answer" onClick={() => setAsk(false)}>
                    Keep going
                  </button>
                  <button type="button" className="ft-answer is-danger" onClick={finish}>
                    End session
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="ft-face">
                  {title ? (
                    <span className="ft-title">{title}</span>
                  ) : (
                    <>
                      <span className="ft-label">{view!.label}</span>
                      <span className="ft-time" role="timer" aria-live="off" aria-label={`${view!.label}, ${formatClock(view!.seconds)}`}>
                        {formatClock(view!.seconds)}
                      </span>
                    </>
                  )}
                </div>
                <div className="ft-actions" role="group" aria-label="Timer controls">
                  {phase === "focus" && (
                    <>
                      <FloatAction icon="coffee" name="Break" main busy={busy} onPress={() => void press("break")} />
                      <FloatAction icon="stop" name="Finish" busy={busy} onPress={finish} />
                    </>
                  )}
                  {(phase === "break" || phase === "over") && view && (
                    <>
                      {view.resume ? (
                        <FloatAction icon="play" name="Resume focus" main busy={busy} onPress={() => void press("resume")} />
                      ) : (
                        <FloatAction icon="check" name={view.breakSlot ? "End break" : "Finish session"} main busy={busy} onPress={finish} />
                      )}
                      <FloatAction sign={`+${BREAK_MINUTES}`} name={`Add ${BREAK_MINUTES} min`} busy={busy} onPress={() => void press("extend")} />
                    </>
                  )}
                  {phase === "done" && <FloatAction icon="check" name={view?.breakSlot ? "End break" : "Save session"} main busy={busy} onPress={finish} />}
                  {phase === "ended" && next && (
                    <FloatAction
                      icon={next.isBreak ? "coffee" : "play"}
                      name={next.isBreak ? "Start break" : "Start next slot"}
                      main
                      busy={busy}
                      onPress={() =>
                        void act(() => {
                          answerBreakAlarm();
                          return next.start();
                        })
                      }
                    />
                  )}
                  {ringing && <FloatAction icon="sound-off" name="Stop alarm" onPress={answerBreakAlarm} />}
                  <FloatAction icon="open-in" name="Open StudyBuddy" main={phase === "ended" && !next && !busy} quiet onPress={openApp} />
                </div>
                <span className={`ft-about${error ? " is-error" : ""}`} aria-live="polite">
                  {error ?? line ?? about}
                </span>
              </>
            )
          }
        </FloatingBuddy>
      </div>

      {view && view.share !== null && (
        <div className="ft-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.min(1, Math.max(0, view.share))})` }} />
        </div>
      )}
    </main>
  );
}

/** One round button. Its name shows at once under it when the student points at it, which the browser's own tips don't. */
function FloatAction({
  icon,
  sign,
  name,
  main,
  quiet,
  busy,
  onPress,
}: {
  icon?: IconName;
  /** Shown instead of an icon. */
  sign?: string;
  name: string;
  main?: boolean;
  /** No outline: it doesn't change the timer. */
  quiet?: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  return (
    <button type="button" className={`ft-btn${main ? " is-main" : quiet ? " is-quiet" : ""}`} aria-label={name} aria-disabled={busy} onClick={() => !busy && onPress()}>
      {icon ? <Icon name={icon} /> : sign}
      <span className="ft-tip" aria-hidden="true">
        {name}
      </span>
    </button>
  );
}

/**
 * Buddy beside the clock. He plays the beat of the moment once, says its line for a few seconds under the clock,
 * and settles. On a break he moves about a little; while focus runs he keeps still and quiet.
 */
function FloatingBuddy({ win, beat, strict, children }: { win: Window; beat: FloatBeat; strict: boolean; children: (line: string | null) => React.ReactNode }) {
  const [pref] = useBuddyPreference();
  const [part, setPart] = useState<{ mood: BuddyMood; act: BuddyAction | null; line: string | null }>({ mood: beat.settle, act: null, line: null });

  const play = useEffectEvent(() => {
    setPart({ mood: beat.mood, act: beat.act ?? null, line: beat.lines[Math.floor(Math.random() * beat.lines.length)] ?? null });
  });
  useEffect(() => {
    const timers = [
      win.setTimeout(() => play(), 0),
      win.setTimeout(() => setPart((p) => ({ ...p, mood: beat.settle, act: beat.then ?? null })), beat.ms),
      win.setTimeout(() => setPart((p) => ({ ...p, line: null, act: null })), LINE_MS),
    ];
    let n = 0;
    const fidget = beat.fidgets && win.setInterval(() => setPart((p) => ({ ...p, act: BUDDY_BREAK_ACTS[n++ % BUDDY_BREAK_ACTS.length] })), BREAK_ACT_MS);
    return () => {
      timers.forEach((t) => win.clearTimeout(t));
      if (fidget) win.clearInterval(fidget);
    };
  }, [win, beat]);

  return (
    <>
      {pref !== "hidden" && (
        <span className="ft-buddy" aria-hidden="true">
          <Buddy mood={strict ? "focused" : part.mood === "focused" ? "idle" : part.mood} action={part.act} strict={strict} />
        </span>
      )}
      {children(pref === "show" ? part.line : null)}
    </>
  );
}
