"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui";
import { muteBuddy, useBuddyMuted } from "@/lib/buddy-sounds";
import { cx } from "@/lib/cx";

/** The brand, the mute button and a way past, over every welcome screen. */
export function WelcomeTop({ night, children }: { night?: boolean; children?: ReactNode }) {
  const muted = useBuddyMuted();
  return (
    <header className={cx("ob-top", night && "is-night")}>
      <span className="sb-brand">
        <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
        StudyBuddy
      </span>
      <span className="ob-top-end">
        <button type="button" className="sb-sound" aria-label={muted ? "Turn Buddy\u2019s sounds on" : "Turn Buddy\u2019s sounds off"} onClick={() => muteBuddy(!muted)}>
          <Icon name={muted ? "sound-off" : "sound"} size={18} />
        </button>
        {children}
      </span>
    </header>
  );
}
