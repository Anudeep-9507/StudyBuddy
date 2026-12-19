"use client";

import { BuddyCompanion } from "@/components/buddy/BuddyCompanion";
import type { BuddyMood } from "@/components/buddy/Buddy";
import { useBuddyPreference } from "@/lib/preferences/store";

/** Buddy sitting on the top edge of the focus slab (72px, still). Wrap the slab's zone in `.bd-perch`. */
export function PerchedBuddy({ mood = "focused" }: { mood?: BuddyMood }) {
  const [pref] = useBuddyPreference();
  if (pref === "hidden") return null;
  return (
    <div className="bd-perch-seat">
      <BuddyCompanion mood={mood} roam={false} startX={0} size={72} height={72} muted={pref === "muted"} />
    </div>
  );
}
