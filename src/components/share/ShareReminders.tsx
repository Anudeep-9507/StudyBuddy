"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { useBuddyTalks } from "@/components/shell/TimerAlarm";
import { useViewer } from "@/components/shell/ViewerProvider";
import { showToast } from "@/components/study-loop/Toaster";
import { useSettings } from "@/lib/preferences/settings";
import { useRoom } from "@/lib/rooms/store";
import { roomClock } from "@/lib/rooms/timer";
import { loadReminderFacts } from "@/lib/share/actions";
import { isInstalled, watchInstall } from "@/lib/share/install";
import { LOOKS, lookOf, markActed, markClaimed, markOpened, markReminded, mayRemind, nextLine, noteVisit, pickReminder, REMINDERS, type ReminderFacts, type ReminderKind, type ReminderLog } from "@/lib/share/reminders";
import { onOpenShare, readLog, sayReminder, useReminder, writeLog, type ShareRequest } from "@/lib/share/store";
import { useRingingBreak } from "@/lib/study-loop/break-alarm";
import { serverClock } from "@/lib/study-loop/clock";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import type { GoalDays } from "@/lib/study-loop/goal-day";
import { reach } from "@/lib/study-loop/reach";
import { isBreakSlot } from "@/lib/study-loop/timer";
import { useTour } from "@/lib/tour/state";
import { CLAIMED, REMINDER } from "./reminder-lines";

/** Offline, or after a new version replaced the files this page knows: no window until the page is loaded again. */
const NoDialog = () => null;
/** The share window was asked for, so it says why it doesn't come, and leaves the next tap free. */
function NoShareDialog({ onClose }: { onClose: (done: boolean) => void }) {
  const said = useEffectEvent(() => {
    showToast({ tone: "danger", title: "Sharing didn\u2019t open. Check your connection and load the page again." });
    onClose(false);
  });
  useEffect(() => said(), []);
  return null;
}
const ReminderPopup = dynamic(() => import("./ReminderPopup").then((m) => m.ReminderPopup, () => NoDialog), { ssr: false });
const ShareDialog = dynamic(() => import("./ShareDialog").then((m) => m.ShareDialog, () => NoShareDialog), { ssr: false });

/** The screen has to be calm this many seconds in a row, so whatever they came for goes first. */
const CALM_SECONDS = 20;
/** Unanswered this long, a bubble or card goes and it waits in the bell. Not while the pointer or the keyboard is on it. */
const SAY_SECONDS = 25;
/** Taken away sooner than this, by focus or another pop-up, it wasn't seen, so it doesn't count. */
const SEEN_SECONDS = 5;
const TYPING_MS = 5000;
/** Nothing may appear under a finger or pointer that is just tapping. */
const TAP_MS = 1500;
const NO_FACTS: ReminderFacts = { weekMinutes: 0, weekDays: 0, focusDays: 0 };
/** For ?remind=. */
const MADE_UP: ReminderFacts = { weekMinutes: 410, weekDays: 5, focusDays: 12 };

/**
 * Buddy's sharing reminders, and the windows they open. Which one may come and how often is in lib/share/reminders.ts.
 * They never come during focus, and wait for whatever else is open on the screen. Buddy's bubble, a card in the corner and a
 * window take turns; the first two go by themselves, and what wasn't answered waits in the bell, without a dot. With Buddy hidden
 * or muted it is always the card. `?remind=keep`, `stats`, `mate` or `tell` shows one to look at, with `&look=bubble`, `card` or
 * `window` and `&line=0` to choose how, and nothing is remembered.
 */
export function ShareReminders({ days }: { days: GoalDays | null }) {
  const { id: user } = useViewer();
  const [settings] = useSettings();
  const focus = useSharedFocus();
  const { room } = useRoom();
  const touring = useTour() !== null;
  const ringing = useRingingBreak() !== null;
  const buddyTalks = useBuddyTalks();
  const reminder = useReminder();
  const path = usePathname();
  const [request, setRequest] = useState<ShareRequest | null>(null);
  const sampled = useRef(false);
  const typedAt = useRef(0);
  const tappedAt = useRef(0);
  /** What was remembered before the one on screen, to go back to when nobody got to see it. */
  const before = useRef<ReminderLog | null>(null);
  /** For which state of the day nothing fitted, so the database isn't asked again until there was more focus. */
  const asked = useRef("");

  useEffect(() => watchInstall(), []);
  useEffect(() => {
    const typed = () => {
      typedAt.current = Date.now();
    };
    const tapped = () => {
      tappedAt.current = Date.now();
    };
    window.addEventListener("keydown", typed);
    window.addEventListener("pointerdown", tapped, true);
    window.addEventListener("pointerup", tapped, true);
    return () => {
      window.removeEventListener("keydown", typed);
      window.removeEventListener("pointerdown", tapped, true);
      window.removeEventListener("pointerup", tapped, true);
    };
  }, []);
  const today = days?.today.day;
  useEffect(() => {
    if (today) writeLog(user, noteVisit(readLog(user), today));
  }, [user, today]);

  /** Only focus and Settings hold them back (Anudeep). Focus is their own, or a room's shared timer; not a break, a pause or a seat in a room. */
  const focusing = () => {
    if (focus && !focus.timer.pausedAt && !isBreakSlot(focus.timer) && focusState(focus).phase === "focus") return true;
    const clock = room && roomClock(room.timer, serverClock.now());
    return clock?.state === "running" && clock.phase === "focus";
  };
  /** One asked for with ?remind= comes whatever they are doing, and only waits for what covers the screen. */
  const calm = useEffectEvent(
    (sample: boolean) =>
      (sample || (!focusing() && !ringing && !path.startsWith("/settings"))) &&
      !touring &&
      !request &&
      !document.querySelector(".sb-modal-scrim:not(:has(.sh-remind)), .sb-scrim, .sk, .gb, .bd-flight, .sb-notice-panel"),
  );
  /** The moment to bring one up: nobody is typing, in a text field or tapping, and no message lies where the card goes. */
  const free = () =>
    document.visibilityState === "visible" &&
    Date.now() - typedAt.current > TYPING_MS &&
    !document.activeElement?.matches("input, textarea, select, [contenteditable=true]") &&
    !document.querySelector(".sl-toasts > *");

  const say = useEffectEvent((kind: ReminderKind, facts: ReminderFacts, sample: boolean) => {
    const log = readLog(user);
    const lines = REMINDER[kind].lines(facts);
    const wanted = new URLSearchParams(sample ? window.location.search : "");
    const line = lines[Number(wanted.get("line") ?? NaN)] ? Number(wanted.get("line")) : nextLine(log, kind, lines.length, Math.random());
    const asked = LOOKS.find((l) => l === wanted.get("look"));
    // Without Buddy there is no bubble to look at.
    const look = asked && (asked !== "bubble" || buddyTalks) ? asked : lookOf(log, buddyTalks);
    const again = kind === "keep" && log.claimed;
    before.current = sample ? null : log;
    if (!sample && today) writeLog(user, markReminded(log, kind, today, line));
    sayReminder({ kind, look, key: `reminder-${kind}-${Date.now()}`, ...(again ? CLAIMED.line : lines[line]), yes: again ? CLAIMED.yes : REMINDER[kind].yes, sample });
  });

  const look = useEffectEvent(async () => {
    const wanted = new URLSearchParams(window.location.search).get("remind");
    const sample = !sampled.current && REMINDERS.find((k) => k === wanted);
    if (sample) {
      sampled.current = true;
      return say(sample, MADE_UP, true);
    }
    if (!today || !days || !settings.shareReminders || !mayRemind(readLog(user), today)) return;
    const on = { installed: isInstalled(), studied: days.today.doneMinutes > 0 };
    let facts = NO_FACTS;
    if (on.studied) {
      const key = `${today} ${days.today.doneMinutes}`;
      if (asked.current === key) return;
      asked.current = key;
      const read = await reach(loadReminderFacts());
      if (!read.ok) {
        asked.current = "";
        return;
      }
      facts = read.facts;
    }
    // Another tab may have shown one meanwhile, or the screen filled up. A calm screen later tries again.
    if (!calm(false) || !free()) {
      asked.current = "";
      return;
    }
    const kind = pickReminder(readLog(user), today, facts, on);
    if (kind) say(kind, facts, false);
  });

  const talking = reminder !== null;
  const isSample = reminder?.sample ?? false;
  const inWindow = reminder?.look === "window";
  const enabled = settings.shareReminders;
  useEffect(() => {
    if (talking) return;
    let quiet = 0;
    const needed = new URLSearchParams(window.location.search).has("remind") && !sampled.current ? 2 : CALM_SECONDS;
    if (!enabled && needed === CALM_SECONDS) return;
    const id = window.setInterval(() => {
      quiet = calm(needed !== CALM_SECONDS) && free() ? quiet + 1 : 0;
      if (quiet < needed || Date.now() - tappedAt.current < TAP_MS) return;
      quiet = 0;
      void look();
    }, 1000);
    return () => window.clearInterval(id);
  }, [talking, enabled]);

  const unseen = useEffectEvent(() => {
    if (before.current) writeLog(user, before.current);
    else sampled.current = false;
    asked.current = "";
  });

  // Said once. Its time doesn't run while they are in another tab or a message covers it. Anything that needs the screen, or
  // enough time, takes it away; the bell still has it.
  useEffect(() => {
    if (!talking) return;
    let said = 0;
    const id = window.setInterval(() => {
      if (!calm(isSample)) {
        if (said < SEEN_SECONDS) unseen();
        return sayReminder(null);
      }
      if (document.visibilityState !== "visible" || document.querySelector(".sl-toasts > *")) return;
      if (!document.querySelector(":is(.bd-roam-bubble, .sh-corner):is(:hover, :focus-within)")) said += 1;
      if (said >= SAY_SECONDS && !inWindow) sayReminder(null);
    }, 1000);
    return () => window.clearInterval(id);
  }, [talking, inWindow, isSample]);
  useEffect(() => () => sayReminder(null), []);

  useEffect(
    () =>
      onOpenShare((next) => {
        sayReminder(null);
        const log = readLog(user);
        // Taken up on it, in his bubble or the bell.
        if (log.bell?.kind === next.kind) writeLog(user, markOpened(log, next.kind, log.bell.day));
        setRequest(next.kind === "keep" ? { kind: "keep", claimed: log.claimed } : next);
      }),
    [user],
  );

  if (!request) return reminder && reminder.look !== "bubble" ? <ReminderPopup key={reminder.key} reminder={reminder} onClose={() => sayReminder(null)} /> : null;
  return (
    <ShareDialog
      request={request}
      onClaim={() => writeLog(user, markClaimed(readLog(user)))}
      onDone={() => today && writeLog(user, markActed(readLog(user), request.kind, today))}
      onClose={(done) => {
        setRequest(null);
        if (done) emitBuddy(request.kind === "keep" ? "kept" : "shared", { target: null });
      }}
    />
  );
}
