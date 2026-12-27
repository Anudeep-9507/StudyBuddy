"use client";

import { useEffect } from "react";
import { isTouring } from "@/lib/tour/state";
import { emitBuddy } from "./buddyBus";

const greeted = new Set<string>();

/** Buddy waves at a page that has nothing on it yet: once per visit to the site, never at each return to it. */
export function useEmptyPage(page: string, empty: boolean) {
  useEffect(() => {
    if (!empty || greeted.has(page)) return;
    const t = setTimeout(() => {
      // On the tour he is busy showing the way.
      if (isTouring()) return;
      greeted.add(page);
      emitBuddy("empty-page", { target: null });
    }, 900);
    return () => clearTimeout(t);
  }, [page, empty]);
}
