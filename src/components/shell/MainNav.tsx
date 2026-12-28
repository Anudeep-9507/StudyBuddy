"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { DESTINATIONS, isCurrent } from "@/lib/navigation";
import type { NavCounts } from "@/lib/study-loop/nav-counts";
import { TabCount } from "./TabCount";
import { TabLink } from "./TabLink";
import { useAimWords } from "./useAimWords";

/** Syllabus and Revision go by the person's own words (a project plan, practice); until those load, the usual names. */
export function Named({ href, label }: { href: string; label: string }) {
  return (
    <Suspense fallback={label}>
      <AimName href={href} label={label} />
    </Suspense>
  );
}
function AimName({ href, label }: { href: string; label: string }) {
  const w = useAimWords();
  return href === "/syllabus" ? w.plan : href === "/revision" ? w.review.page : label;
}

/** The pill tabs in the top bar (md and up), with their counts. Revision and Calendar share one pill group. */
export function MainNav({ counts }: { counts: Promise<NavCounts> }) {
  const pathname = usePathname();
  const tab = (d: (typeof DESTINATIONS)[number]) => (
    <TabLink key={d.href} href={d.href} className="sb-tab" aria-current={isCurrent(pathname, d.href) ? "page" : undefined}>
      <Named href={d.href} label={d.label} />
      <TabCount href={d.href} counts={counts} />
    </TabLink>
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

/** The bottom tab bar on phones: icon, label and count. Tapping the tab you are on goes back to the top of the screen. */
export function TabBar({ counts }: { counts: Promise<NavCounts> }) {
  const pathname = usePathname();
  return (
    <nav className="sb-tabbar" aria-label="Main">
      {DESTINATIONS.map((d) => (
        <TabLink
          key={d.href}
          href={d.href}
          className="sb-tab"
          aria-current={isCurrent(pathname, d.href) ? "page" : undefined}
          onClick={(e) => {
            if (pathname !== d.href) return;
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          }}
        >
          <span className="sb-tab-icon">
            <Icon name={d.icon} size={20} />
          </span>
          <Named href={d.href} label={d.label} />
          <TabCount href={d.href} counts={counts} />
        </TabLink>
      ))}
    </nav>
  );
}
