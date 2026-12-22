import type { IconName } from "@/components/ui/Icon";

/** The five destinations, the same on every screen size (DESIGN.md: predictable navigation). */
export const DESTINATIONS: ReadonlyArray<{
  href: string;
  label: string;
  icon: IconName;
  /** Neighbouring tabs that share a pill group in the top bar (Revision and Calendar). */
  group?: "review";
}> = [
  { href: "/today", label: "Today", icon: "house" },
  { href: "/syllabus", label: "Syllabus", icon: "book" },
  { href: "/revision", label: "Revision", icon: "later", group: "review" },
  { href: "/calendar", label: "Calendar", icon: "calendar", group: "review" },
  { href: "/rooms", label: "Rooms", icon: "users" },
];

/** True when `pathname` is the destination or a screen inside it. */
export function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
