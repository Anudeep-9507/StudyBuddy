"use client";

import { useEffect, useSyncExternalStore } from "react";
import { emitBuddy } from "@/components/buddy/buddyBus";
import { Icon } from "@/components/ui/Icon";
import "./announcement.css";

const KEY = "sb-announcement-closed";
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
/** For when storage is refused or full: closed until the page is loaded again. */
let closedHere: string | null = null;
function isClosed(id: string): boolean {
  if (closedHere === id) return true;
  try {
    return window.localStorage.getItem(KEY) === id;
  } catch {
    return false;
  }
}

/** A line from the people who run StudyBuddy (/admin/announcements), above every screen until it ends or is closed on this device. */
export function Announcement({ id, message }: { id: string; message: string }) {
  // Closed until the browser says otherwise, so one that was closed never flashes.
  const open = useSyncExternalStore(subscribe, () => !isClosed(id), () => false);
  // Buddy looks up. The words are the announcement's own.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => emitBuddy("info", { target: null }), 1200);
    return () => clearTimeout(t);
  }, [open]);
  if (!open) return null;
  return (
    <aside className="sb-announcement" aria-label="Announcement">
      <Icon name="bell" size={18} />
      <p>{message}</p>
      <button
        type="button"
        aria-label="Close announcement"
        onClick={() => {
          closedHere = id;
          try {
            window.localStorage.setItem(KEY, id);
          } catch {
            /* Refused or full: it stays closed until a reload. */
          }
          listeners.forEach((fn) => fn());
        }}
      >
        <Icon name="x" size={18} />
      </button>
    </aside>
  );
}
