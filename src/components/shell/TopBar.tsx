import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { loadShellStats } from "@/lib/study-loop/server/shell";
import { MainNav } from "./MainNav";
import { ThemeToggle } from "./ThemeToggle";
import { ViewerAvatar } from "./ViewerAvatar";

/**
 * Studio top bar: logo on the left, the centred pill tabs (Revision and Calendar grouped), then the streak
 * pill, theme switch, reminders and the student's avatar. Full width, white, with a hairline underneath.
 */
export function TopBar() {
  return (
    <header className="sb-header">
      <div className="sb-topbar">
        <Link className="sb-brand" href="/today">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
          StudyBuddy
        </Link>
        <MainNav />
        <div className="sb-topbar-end">
          <Suspense fallback={null}>
            <StreakPill />
          </Suspense>
          <ThemeToggle />
          <Suspense fallback={<BellButton due={0} />}>
            <ReminderBell />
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

async function StreakPill() {
  const { streak } = await loadShellStats();
  return (
    <span className="sb-streak-pill">
      <Icon name="flame" size={16} />
      {streak > 0 ? `${streak}-day streak` : "No streak yet"}
    </span>
  );
}

async function ReminderBell() {
  const { revisionsDue } = await loadShellStats();
  return <BellButton due={revisionsDue} />;
}

function BellButton({ due }: { due: number }) {
  return (
    <Link
      href="/revision"
      className="sb-round-btn sb-round-btn-ink sb-bell"
      aria-label={due ? `Reminders, ${due} ${due === 1 ? "revision" : "revisions"} due today` : "Reminders"}
    >
      <Icon name="bell" size={20} />
      {due > 0 && <span className="sb-bell-dot" aria-hidden="true" />}
    </Link>
  );
}
