"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isCurrent } from "@/lib/navigation";

const PAGES = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/students", label: "Students" },
  { href: "/admin/rooms", label: "Rooms" },
  { href: "/admin/feedback", label: "Feedback" },
  { href: "/admin/announcements", label: "Announcements" },
];

export function AdminNav() {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);

  // On a phone the row is wider than the screen: bring the open page's tab into sight.
  useEffect(() => {
    const row = nav.current;
    const tab = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && tab) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav ref={nav} className="ad-nav" aria-label="Admin">
      {PAGES.map((p) => (
        <Link key={p.href} href={p.href} className="ad-tab" aria-current={(p.href === "/admin" ? pathname === p.href : isCurrent(pathname, p.href)) ? "page" : undefined}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
