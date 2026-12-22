"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { DESTINATIONS, isCurrent } from "@/lib/navigation";

/** The pill tabs in the top bar (md and up). Revision and Calendar share one pill group. */
export function MainNav() {
  const pathname = usePathname();
  const tab = (d: (typeof DESTINATIONS)[number]) => (
    <Link key={d.href} href={d.href} className="sb-tab" aria-current={isCurrent(pathname, d.href) ? "page" : undefined}>
      {d.label}
    </Link>
  );
  const items: ReactNode[] = [];
  for (let i = 0; i < DESTINATIONS.length; i++) {
    const d = DESTINATIONS[i];
    if (!d.group) {
      items.push(tab(d));
      continue;
    }
    const group = [d];
    while (DESTINATIONS[i + 1]?.group === d.group) group.push(DESTINATIONS[++i]);
    items.push(
      <div key={d.group} role="group" aria-label={group.map((g) => g.label).join(" and ")} className="sb-tab-group">
        {group.map(tab)}
      </div>,
    );
  }
  return (
    <nav className="sb-nav" aria-label="Main">
      {items}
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
