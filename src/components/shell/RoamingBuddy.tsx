"use client";

import { BuddyCompanion } from "@/components/buddy/BuddyCompanion";
import { useBuddyPreference } from "@/lib/preferences/store";

/** Buddy wandering along the bottom edge of a screen, on a stage no taller than 160px, in normal flow. */
export function RoamingBuddy() {
  const [pref] = useBuddyPreference();
  if (pref === "hidden") return null;
  return (
    <div className="sb-roam">
      <BuddyCompanion size={72} height={140} muted={pref === "muted"} />
    </div>
  );
}
