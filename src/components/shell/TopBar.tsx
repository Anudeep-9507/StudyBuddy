import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { loadNavCounts } from "@/lib/study-loop/server/nav-counts";
import { loadNoticeData } from "@/lib/study-loop/server/notices";
import { loadSharedFocus } from "@/lib/study-loop/server/queries";
import { sharedFocus } from "@/lib/study-loop/session";
import { loadStreak } from "@/lib/study-loop/server/streak";
import { loadSeat } from "@/lib/rooms/server/queries";
import { FocusSync } from "./FocusSync";
import { MainNav } from "./MainNav";
import { MobileTitle } from "./MobileTitle";
import { NotificationBell } from "./NotificationBell";
import { RoomSync } from "./RoomSync";
import { StreakPill } from "./StreakPill";
import { ThemeToggle } from "./ThemeToggle";
import { ViewerAvatar } from "./ViewerAvatar";

/**
 * Studio top bar: logo on the left, the centred pill tabs (Revision and Calendar grouped), then the streak
 * pill, theme switch, notifications and the student's avatar. A white bar floating on the canvas, all four corners round.
 * On phones it is an app bar that stays at the top (mobile.css): the screen's name, the streak, the bell and the avatar.
 */
export function TopBar() {
  return (
    <header className="sb-header">
      <div className="sb-topbar">
        <Link className="sb-brand" href="/today">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
          StudyBuddy
        </Link>
        <MobileTitle />
        <MainNav counts={loadNavCounts()} />
        <div className="sb-topbar-end">
          <Suspense fallback={null}>
            <LoadedStreak />
          </Suspense>
          <ThemeToggle />
          <Suspense fallback={null}>
            <FocusSeed />
          </Suspense>
          <Suspense fallback={null}>
            <RoomSeed />
          </Suspense>
          <Suspense fallback={<BellLoading />}>
            <LoadedBell />
          </Suspense>
          <Link href="/settings" className="sb-avatar-link sb-topbar-avatar" aria-label="Settings and profile">
            {/* The avatar waits for the session; the rest of the bar is in the static shell. */}
            <Suspense fallback={<span className="sb-avatar sb-avatar-md" aria-hidden="true" />}>
              <ViewerAvatar />
            </Suspense>
          </Link>
        </div>
      </div>
    </header>
  );
}

async function LoadedStreak() {
  return <StreakPill initial={await loadStreak()} />;
}

/** The open focus session, so every screen knows when focus is running (Buddy stays strict off Today too). */
async function FocusSeed() {
  const { open, serverNow } = await loadSharedFocus();
  return <FocusSync focus={open && sharedFocus(open)} serverNow={serverNow} />;
}

/** The study room the student sits in, so they stay in it on every screen. */
async function RoomSeed() {
  return <RoomSync {...await loadSeat()} />;
}

async function LoadedBell() {
  return <NotificationBell data={await loadNoticeData()} />;
}

/** The bell while its notifications load. */
function BellLoading() {
  return (
    <span className="sb-round-btn sb-round-btn-ink" aria-hidden="true">
      <Icon name="bell" size={20} />
    </span>
  );
}
