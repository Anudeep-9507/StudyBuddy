"use client";

import { useEffect } from "react";
import { serverClock } from "@/lib/study-loop/clock";
import { publishFocus, type SharedFocus } from "@/lib/study-loop/focus-store";

/** Hands the server's view of the open session to the browser's shared focus store (see focus-store.ts). */
export function FocusSync({ focus, serverNow }: { focus: SharedFocus | null; serverNow: number }) {
  useEffect(() => {
    serverClock.sync(serverNow);
    publishFocus(focus);
  }, [focus, serverNow]);
  return null;
}
