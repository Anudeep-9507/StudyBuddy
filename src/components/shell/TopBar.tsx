import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { MainNav } from "./MainNav";
import { ViewerAvatar } from "./ViewerAvatar";

/** Logo and name, the five tabs, then reminders and the user's avatar. No sidebar. */
export function TopBar() {
  return (
    <header className="sb-topbar">
      <Link className="sb-brand" href="/today">
        <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
        StudyBuddy
      </Link>
      <MainNav />
      <div className="sb-topbar-end">
        <Button variant="ghost" size="sm" icon="bell" aria-label="Reminders" />
        <Link href="/settings" className="sb-avatar-link" aria-label="Settings and profile">
          {/* The avatar waits for the session; the rest of the bar is in the static shell. */}
          <Suspense fallback={<span className="sb-avatar sb-avatar-sm" aria-hidden="true" />}>
            <ViewerAvatar />
          </Suspense>
        </Link>
      </div>
    </header>
  );
}
