"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { DESTINATIONS, isCurrent } from "@/lib/navigation";
import { useTheme } from "@/lib/preferences/store";
import { Named } from "./MainNav";

/** Screens opened from a tab. They get a way back instead of the logo. The deepest path comes first. */
const INNER = [
  { href: "/revision/notes", label: "Note", back: "/revision", from: "Revision" },
  { href: "/tests", label: "Tests", back: "/syllabus", from: "Syllabus" },
  { href: "/analysis", label: "Analysis", back: "/today", from: "Today" },
  { href: "/settings", label: "Settings", back: "/today", from: "Today" },
];

/**
 * The left of the top bar on phones: the screen's name, with the logo on the five tabs and a back arrow on the
 * screens inside them. A screen with unsaved work can stop the way back by cancelling `sb-back`.
 */
export function MobileTitle() {
  const pathname = usePathname();
  const inner = INNER.find((s) => isCurrent(pathname, s.href));
  const tab = inner ? undefined : DESTINATIONS.find((d) => isCurrent(pathname, d.href));
  const label = inner?.label ?? tab?.label ?? "StudyBuddy";
  return (
    <div className="sb-mobile-title">
      {inner ? (
        <Link
          href={inner.back}
          className="sb-mobile-back"
          aria-label={`Back to ${inner.from}`}
          onClick={(e) => {
            if (!window.dispatchEvent(new Event("sb-back", { cancelable: true }))) e.preventDefault();
          }}
        >
          <Icon name="chevron" size={24} className="sb-flip" />
        </Link>
      ) : (
        <Image src="/brand/studybuddy-icon.png" alt="" width={30} height={30} priority />
      )}
      <span className="sb-mobile-name">{tab ? <Named href={tab.href} label={label} /> : label}</span>
      <ThemeColor />
    </div>
  );
}

/** Colours the phone's status bar like the page under it, in both themes. */
function ThemeColor() {
  const [theme] = useTheme();
  useEffect(() => {
    const canvas = getComputedStyle(document.documentElement).getPropertyValue("--st-canvas").trim();
    if (canvas) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", canvas));
  }, [theme]);
  return null;
}
