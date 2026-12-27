"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { BuddyEvent } from "@/components/buddy/BuddyCompanion";
import type { BuddyMood } from "@/components/buddy/Buddy";
import { BuddyRoamer } from "@/components/buddy/BuddyRoamer";
import { REMINDER } from "@/components/share/reminder-lines";
import { ReminderActions } from "@/components/share/ReminderActions";
import { BUDDY_SCALE, CHAT_GAP, useSettings } from "@/lib/preferences/settings";
import { useBuddyPreference } from "@/lib/preferences/store";
import { useReminder } from "@/lib/share/store";
import { useRingingBreak } from "@/lib/study-loop/break-alarm";
import { useTour } from "@/lib/tour/state";
import { announceBuddy, BreakOverActions, useBreakOverLine } from "./TimerAlarm";
import { useAwayFocus } from "./useAwayFocus";

const PHONE = "(max-width: 719px)";
function subscribe(fn: () => void) {
  const mq = window.matchMedia(PHONE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/**
 * Buddy loose on the screen: small while roaming (50px, 44px on phones), full size on his home perch. One per screen.
 * Today passes its own mood and events. Every other screen follows the open focus session (useAwayFocus), so he
 * stays strict there while focus runs.
 */
export function RoamingBuddy({ mood: ownMood, event: ownEvent, home }: { mood?: BuddyMood; event?: BuddyEvent | null; home?: string }) {
  const away = useAwayFocus(ownMood === undefined);
  const mood = ownMood ?? away.mood;
  const event = ownEvent ?? away.event;
  const [pref] = useBuddyPreference();
  const [settings] = useSettings();
  const k = BUDDY_SCALE[settings.buddySize];
  const phone = useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches, () => false);
  // While the alarm rings he says why, with the buttons that stop it.
  const talks = pref === "show";
  useEffect(() => (talks ? announceBuddy() : undefined), [talks]);
  const ringing = useRingingBreak();
  const line = useBreakOverLine(ringing);
  // Now and then, a reminder to share or bookmark (ShareReminders). The alarm goes first.
  const reminder = useReminder();
  // On the tour he is already on screen, showing the way.
  const touring = useTour() !== null;
  if (pref === "hidden" || touring) return null;
  return <BuddyRoamer mood={mood} event={event} home={home} size={Math.round((phone ? 44 : 50) * k)}
      homeSize={Math.round((phone ? 68 : 88) * k)}
      roam={settings.buddyRoam}
      reactive={settings.buddyReact}
      chattiness={CHAT_GAP[settings.buddyChat]} muted={pref === "muted"}
      prompt={
        !talks
          ? null
          : ringing
            ? { key: ringing.key, text: line, actions: <BreakOverActions alarm={ringing} /> }
            : reminder?.look === "bubble"
              ? { key: reminder.key, text: reminder.text, act: REMINDER[reminder.kind].act, actions: <ReminderActions reminder={reminder} /> }
              : null
      } />;
}
