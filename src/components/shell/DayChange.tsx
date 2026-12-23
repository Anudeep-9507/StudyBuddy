"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { serverClock } from "@/lib/study-loop/clock";
import { localDate } from "@/lib/study-loop/dates";
import { useViewer } from "./ViewerProvider";

/** Loads the screen again when the student's day changes, so a page left open overnight doesn't keep showing yesterday. */
export function DayChange() {
  const router = useRouter();
  const timeZone = useViewer().timezone || "UTC";
  useEffect(() => {
    const today = () => localDate(new Date(serverClock.now()), timeZone);
    let day = today();
    const check = () => {
      const now = today();
      if (now === day) return;
      day = now;
      router.refresh();
    };
    // A sleeping laptop stops the clock, so coming back to the tab checks at once.
    document.addEventListener("visibilitychange", check);
    const stop = serverClock.subscribe(check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      stop();
    };
  }, [router, timeZone]);
  return null;
}
