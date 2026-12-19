"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { DESTINATIONS, isCurrent } from "@/lib/navigation";

/** The five text tabs in the top bar (desktop). Hidden below 1100px, where the tab bar takes over. */
export function MainNav() {
  const pathname = usePathname();
  return (
    <nav className="sb-nav" aria-label="Main">
      {DESTINATIONS.map((d) => (
        <Link key={d.href} href={d.href} className="sb-tab" aria-current={isCurrent(pathname, d.href) ? "page" : undefined}>
          {d.label}
        </Link>
      ))}
    </nav>
  );
}

/** The sticky bottom tab bar (tablet and mobile): icon and label, 56px minimum width each. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="sb-tabbar" aria-label="Main">
      {DESTINATIONS.map((d) => (
        <Link key={d.href} href={d.href} className="sb-tab" aria-current={isCurrent(pathname, d.href) ? "page" : undefined}>
          <Icon name={d.icon} size={20} />
          {d.label}
        </Link>
      ))}
    </nav>
  );
}
