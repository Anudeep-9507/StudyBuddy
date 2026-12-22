"use client";

import { BuddyCompanion, type BuddyEvent } from "@/components/buddy/BuddyCompanion";
import type { BuddyMood } from "@/components/buddy/Buddy";
import { useBuddyPreference } from "@/lib/preferences/store";

/** Buddy sitting on the top edge of the focus slab (72px by default, still). Wrap the slab's zone in `.bd-perch`. */
export function PerchedBuddy({
  mood = "focused",
  event,
  size = 72,
  align = "left",
}: {
  mood?: BuddyMood;
  event?: BuddyEvent | null;
  size?: number;
  /** Which end of the seat he sits at. */
  align?: "left" | "right";
}) {
  const [pref] = useBuddyPreference();
  if (pref === "hidden") return null;
  return (
    <div className="bd-perch-seat">
      <BuddyCompanion mood={mood} event={event} roam={false} startX={align === "right" ? 100000 : 0} size={size} height={size} muted={pref === "muted"} />
    </div>
  );
}
