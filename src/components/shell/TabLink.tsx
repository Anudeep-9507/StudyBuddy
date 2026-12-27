"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A tab that loads its screen's data once someone points at it, touches it or reaches it with the keyboard, a moment
 * before the click. The other tabs only load their empty shell, so no reads are spent on screens nobody opens.
 */
export function TabLink(props: ComponentProps<typeof Link>) {
  const [likely, setLikely] = useState(false);
  const soon = () => setLikely(true);
  return (
    <Link {...props} prefetch={likely ? true : "auto"} onPointerEnter={soon} onPointerDown={soon} onFocus={soon} onPointerLeave={() => setLikely(false)} onBlur={() => setLikely(false)} />
  );
}
