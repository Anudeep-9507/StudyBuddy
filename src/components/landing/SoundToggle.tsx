"use client";

import { useState } from "react";
import { Icon } from "@/components/ui";
import { muteTour, playTap, tourMuted } from "@/lib/tour/sounds";

/** The page only makes a sound when something is pressed. This turns that off. */
export function SoundToggle() {
  const [muted, setMuted] = useState(false);
  return (
    <button
      type="button"
      className="sb-round-btn"
      aria-label={muted ? "Turn sounds on" : "Turn sounds off"}
      onClick={() => {
        // Read at the press: an earlier visit, or the tour, may have turned sounds off already.
        const off = !(muted || tourMuted());
        muteTour(off);
        setMuted(off);
        playTap();
      }}
    >
      <Icon name={muted ? "sound-off" : "sound"} size={18} />
    </button>
  );
}
