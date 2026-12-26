"use client";

import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import { useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import { closerTo, type AimProgress } from "@/lib/study-loop/closer";
import { serverClock } from "@/lib/study-loop/clock";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import { useLastBreakAlarm } from "@/lib/study-loop/break-alarm";
import { addDays, localDate, localMinutes, type ISODate } from "@/lib/study-loop/dates";
import { dueDay, goalMet, markDay, NO_DAY_NOTED, noteDay, type DayNoted, type GoalDay, type GoalDays } from "@/lib/study-loop/goal-day";
import { onShowDay } from "@/lib/study-loop/show-day";
import type { Streak, StreakDay } from "@/lib/study-loop/streak";
import { isBreakSlot } from "@/lib/study-loop/timer";
import { asksGoal, goalReached, markAsked, markGoalReached, markShown, nextMoment, noteStreak, NOTHING_NOTED, type Noted } from "@/lib/study-loop/streak-moments";
import { onPickStreakGoal, saveStreakGoal, useStreak } from "@/lib/study-loop/streak-store";
import { useTour } from "@/lib/tour/state";
import type { MomentPopupProps } from "./MomentPopup";
import type { Moment, Scene } from "./StreakMoment";

/** Offline, or after a new version replaced the files this page knows: no pop-up until the page is loaded again, but the rest works on. */
const NoPopup = () => null;
const MomentPopup = dynamic(() => import("./MomentPopup").then((m) => m.MomentPopup, () => NoPopup), { ssr: false });

/** The screen has to be free this many looks in a row, a second apart, so a form about to open goes first. */
const LOOKS = 2;
/** After the day's snapshot, a question about the streak goal waits this long. */
const QUIET_MS = 30 * 60_000;
/** Left open over midnight, the app holds yesterday's snapshot back until this hour, or until it is opened again. */
const MORNING = 4 * 60;

/** Nothing opens while they are typing, or a key meant for a note would answer Buddy. */
const TYPING_MS = 3000;

/** What this device has shown, per account. */
function notes<T extends object>(key: string, none: T) {
  /** Used when storage is closed to us (private mode). */
  const here = new Map<string, T>();
  return {
    load(user: string): T {
      try {
        const raw = window.localStorage.getItem(`${key}:${user}`);
        if (raw) return { ...none, ...(JSON.parse(raw) as Partial<T>) };
      } catch {
        // Falls through to what this tab knows.
      }
      return here.get(user) ?? none;
    },
    save(user: string, noted: T) {
      here.set(user, noted);
      try {
        window.localStorage.setItem(`${key}:${user}`, JSON.stringify(noted));
      } catch {
        // Not remembered past this tab.
      }
    },
  };
}
const streakNotes = notes<Noted>("sb-streak-moments", NOTHING_NOTED);
const dayNotes = notes<DayNoted>("sb-goal-days", NO_DAY_NOTED);

/** `?streak=gained`, `earned`, `granted`, `frozen`, `goal` (one reached) or `ask` (the first one) shows a moment with made-up days, to look at it. Nothing is saved. */
function preview(real: Streak): Moment | null {
  const want = new URLSearchParams(window.location.search).get("streak");
  if (want !== "gained" && want !== "earned" && want !== "granted" && want !== "frozen" && want !== "goal" && want !== "ask") return null;
  const frozen = want === "frozen";
  const granted = want === "granted";
  const days = real.days.map((d, i): StreakDay => {
    const status = i === 6 ? (frozen || granted ? "open" : "completed") : i === 5 && frozen ? "frozen" : "completed";
    return { ...d, status, minutes: 32, freezeEarned: i === 6 && want === "earned", granted: i === 5 && granted };
  });
  const reached = want === "goal";
  const goal = want === "ask" ? null : { id: 0, days: reached ? 7 : 14, reachedOn: reached ? real.today : null };
  const streak = { ...real, goal, goalsReached: reached ? 1 : 0, streak: want === "earned" ? 5 : 7, longest: 12, totalDays: 20, freezes: want === "earned" ? 2 : 1, freezeProgress: want === "earned" ? 0 : 2, todayDone: !frozen && !granted, days };
  return { kind: granted ? "granted" : frozen ? "frozen" : want === "ask" ? "goal" : "gained", streak, reached, asks: reached || want === "ask" };
}

/** With `?aim=exam`, `skill`, `habit`, `soon`, `today` or `none` on top, a made-up one instead of their own. */
function previewAim(real: AimProgress | null, { today }: Streak): AimProgress | null {
  const want = new URLSearchParams(window.location.search).get("aim");
  const before = { days: 41, seconds: 52 * 3600 + 1440 };
  const startsOn = addDays(today, -60);
  if (want === "none") return { exam: null, today, before };
  if (want === "skill") return { exam: { kind: "skill", name: "Hold a chat in Spanish", date: null, startsOn }, today, before };
  if (want === "habit") return { exam: { kind: "habit", name: "Read every evening", date: null, startsOn }, today, before };
  const left = { exam: 142, soon: 3, today: 0 }[want ?? ""];
  return left === undefined ? real : { exam: { kind: "exam", name: "UPSC Prelims", date: addDays(today, left), startsOn }, today, before };
}

/** What the day in `s` that was just gained brought them closer to. */
function closerOf(s: Streak, aim: AimProgress | null) {
  const gained = s.todayDone ? s.days.at(-1) : s.days.at(-2);
  return gained ? closerTo(s, gained, aim) : null;
}

/** `?snapshot=done`, `over` (well past the goal), `missed` or `none` (a day without focus) shows the goal's snapshot with a made-up day. Nothing is saved. */
function previewDay(real: GoalDays): { days: GoalDays; day: GoalDay } | null {
  const want = new URLSearchParams(window.location.search).get("snapshot");
  if (want !== "done" && want !== "over" && want !== "missed" && want !== "none") return null;
  const slot = (id: string, title: string, startTime: string, minutes: number) => ({ id, title, startTime, minutes });
  const base = { goalMinutes: 120, slots: 4, running: false };
  const today: GoalDay = { ...base, day: real.today.day, doneMinutes: 0, subjects: [], slots: 1, slotsDone: 0, left: [slot("p4", "Biology", "16:00", 45)] };
  const tomorrow = [slot("p5", "Physics", "09:00", 50), slot("p6", "Maths", "10:00", 50)];
  if (want === "done" || want === "over") {
    const more = want === "over" ? 35 : 0;
    const day: GoalDay = { ...today, doneMinutes: 130 + more, subjects: [{ name: "Physics", minutes: 70 + more }, { name: "Maths", minutes: 40 }, { name: "Chemistry", minutes: 20 }], slots: 4, slotsDone: 3 };
    return { day, days: { ...real, today: day, last: null, tomorrow, revisionsDue: 2 } };
  }
  const left = [slot("p2", "Chemistry", "17:00", 40), slot("p3", "Maths", "18:00", 30)];
  const day: GoalDay = {
    ...base,
    day: new Date(Date.parse(real.today.day) - 86_400_000).toISOString().slice(0, 10),
    doneMinutes: want === "none" ? 0 : 50,
    subjects: want === "none" ? [] : [{ name: "Physics", minutes: 50 }],
    slots: 3,
    slotsDone: want === "none" ? 0 : 1,
    left,
  };
  return { day, days: { ...real, today, last: day, tomorrow, revisionsDue: 2 } };
}

/**
 * Decides when Buddy's pop-up opens, for the streak and for the daily goal's snapshot. One pop-up for both: when a day
 * ends up in each of them at once, the streak goes first and the snapshot follows in the same card. The snapshot's own
 * rules are in goal-day.ts.
 *
 * Of the streak, each day gained or granted, each freeze used and each goal reached is shown once, and whoever has no goal to work
 * on is asked for one, once a day until they pick. Everything waits until the screen is free: not over the tour, a form
 * or a question, or while they type. A day gained is celebrated the moment it is, with the timer running on
 * underneath; everything else waits for the end of the focus. The snapshot and every question about the goal also wait
 * for the end of a break and its alarm.
 */
export function StreakMoments({ days, aim }: { days: GoalDays | null; aim: AimProgress | null }) {
  const { id: user, name } = useViewer();
  const read = useStreak();
  const focus = useSharedFocus();
  const { room, mine } = useRoom();
  const touring = useTour() !== null;
  const [open, setOpen] = useState<{ streak: Moment | null; day: MomentPopupProps["day"]; sample: boolean } | null>(null);
  const previewed = useRef(false);
  /** Until when a plain question about the streak goal waits. */
  const quietUntil = useRef(0);
  /** The day the student last opened or came back to the app on. */
  const openedOn = useRef<ISODate | null>(null);
  const timeZone = days?.timeZone ?? "UTC";
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === "visible") openedOn.current = localDate(new Date(serverClock.now()), timeZone);
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [timeZone]);

  const typedAt = useRef(0);
  useEffect(() => {
    const typed = () => {
      typedAt.current = Date.now();
    };
    window.addEventListener("keydown", typed);
    return () => window.removeEventListener("keydown", typed);
  }, []);

  /** "live" is a free screen with the focus timer, or the room's, running. */
  const free = (): boolean | "live" => {
    if (touring || document.visibilityState !== "visible" || Date.now() - typedAt.current < TYPING_MS) return false;
    if (document.querySelector(".sb-modal-scrim, .sb-scrim, .gb, .bd-flight, .sb-notice-panel, .bd-roamer.has-prompt")) return false;
    const phase = focus && focusState(focus).phase;
    if (phase === "break-over") return false;
    const clock = room && mine === "auto" ? roomClock(room.timer, serverClock.now()) : null;
    return phase === "focus" || (clock?.state === "running" && clock.phase === "focus") ? "live" : true;
  };
  const canShow = useEffectEvent(free);
  // The alarm at the end of a break needs its buttons, which the pop-up would cover.
  const ringing = !!useLastBreakAlarm()?.until;
  const answered = useEffectEvent(() => !ringing);
  const resting = useEffectEvent(() => !!focus && (focusState(focus).phase === "break" || isBreakSlot(focus.timer)));

  /** What is due now, by what this device has shown. Another tab may have shown it meanwhile, so it is read each time. */
  const due = useEffectEvent((): { streak: Moment | null; day: GoalDay | null } => {
    const day = days && dueDay(days, dayNotes.load(user));
    if (!read) return { streak: null, day };
    const { streak } = read;
    const noted = streakNotes.load(user);
    const reached = goalReached(streak, noted);
    // The snapshot has a question of its own, so a plain "pick a goal" comes another time.
    const quiet = !reached && (!!day || Date.now() < quietUntil.current);
    const kind = nextMoment(streak, noted);
    return { streak: !kind || (kind === "goal" && quiet) ? null : { kind, streak, reached, asks: !quiet && asksGoal(streak, noted) }, day };
  });
  /** Yesterday is looked back on when the app is opened, not on the stroke of midnight. */
  const isMorning = useEffectEvent((day: GoalDay) => {
    if (!days || goalMet(day) || openedOn.current === days.today.day) return true;
    return localMinutes(new Date(serverClock.now()), timeZone) >= MORNING;
  });
  const samples = useEffectEvent(() => {
    if (previewed.current) return null;
    const streak = read && preview(read.streak);
    const day = days && previewDay(days);
    return streak || day ? { streak: streak || null, day: day || null, sample: true } : null;
  });

  useEffect(() => {
    if (open || (!read && !days)) return;
    if (read) streakNotes.save(user, noteStreak(read.streak, streakNotes.load(user)));
    if (days) dayNotes.save(user, noteDay(days, dayNotes.load(user)));
    const sample = samples();
    const first = due();
    if (!sample && !first.streak && !first.day) return;
    let looks = 0;
    const id = window.setInterval(() => {
      const can = answered() && canShow();
      looks = can ? looks + 1 : 0;
      if (looks < LOOKS) return;
      if (sample) {
        previewed.current = true;
        return setOpen(sample);
      }
      const now = due();
      if (can === "live") {
        // The study today needs just came in. The rest of what it brought waits until they stop.
        if (now.streak?.kind !== "gained") return;
        streakNotes.save(user, markShown("gained", now.streak.streak, streakNotes.load(user)));
        return setOpen({ streak: { ...now.streak, reached: false, asks: false, live: true }, day: null, sample: false });
      }
      const day = now.day && isMorning(now.day) ? now.day : null;
      if (resting()) {
        // Only the short celebrations fit in a break. A goal that was reached keeps its trophy for after it.
        if (!now.streak || now.streak.kind === "goal") return;
        streakNotes.save(user, markShown(now.streak.kind, now.streak.streak, streakNotes.load(user)));
        return setOpen({ streak: { ...now.streak, reached: false, asks: false }, day: null, sample: false });
      }
      if (now.streak) streakNotes.save(user, markShown(now.streak.kind, now.streak.streak, streakNotes.load(user)));
      if (now.streak || day) setOpen({ streak: now.streak, day: day && days && { day, days }, sample: false });
    }, 1000);
    return () => window.clearInterval(id);
  }, [read, days, user, open]);

  // "Pick one" in the streak's panel.
  const ask = useEffectEvent(() => {
    if (read && !open) setOpen({ streak: { kind: "goal", streak: read.streak, reached: false, asks: true }, day: null, sample: false });
  });
  useEffect(() => onPickStreakGoal(() => ask()), []);

  // "See your day" on the goal card.
  const look = useEffectEvent(() => {
    if (days && !open) setOpen({ streak: null, day: { day: days.today, days }, sample: false });
  });
  useEffect(() => onShowDay(() => look()), []);

  if (ringing && open) setOpen(null);

  if (!open) return null;
  const { sample } = open;
  const seen = (scene: Scene) => {
    if (sample || !open.streak) return;
    if (scene === "reached") streakNotes.save(user, markGoalReached(open.streak.streak, streakNotes.load(user)));
    if (scene === "pick") streakNotes.save(user, markAsked(open.streak.streak, streakNotes.load(user)));
  };
  return (
    <MomentPopup
      {...open}
      name={name}
      closer={open.streak?.kind === "gained" ? closerOf(open.streak.streak, sample ? previewAim(aim, open.streak.streak) : aim) : null}
      onScene={seen}
      onGoal={(goal) => (sample ? Promise.resolve(true) : saveStreakGoal(goal))}
      onDay={(day) => {
        quietUntil.current = Date.now() + QUIET_MS;
        if (!sample) dayNotes.save(user, markDay(day, dayNotes.load(user)));
      }}
      onClose={() => setOpen(null)}
    />
  );
}
