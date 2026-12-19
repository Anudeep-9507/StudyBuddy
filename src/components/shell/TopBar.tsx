import Image from "next/image";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { MainNav } from "./MainNav";

export interface Viewer {
  name: string;
  avatarUrl?: string;
}

/** Logo and name, the five tabs, then reminders and the user's avatar. No sidebar. */
export function TopBar({ viewer }: { viewer: Viewer }) {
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
          <Avatar name={viewer.name} src={viewer.avatarUrl} size="sm" />
        </Link>
      </div>
    </header>
  );
}
