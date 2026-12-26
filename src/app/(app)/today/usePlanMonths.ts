"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { monthOf } from "@/lib/study-loop/calendar";
import type { ISODate } from "@/lib/study-loop/dates";
import type { PlanMonth } from "@/lib/study-loop/plan-days";
import { loadPlanMonth } from "@/lib/study-loop/server/plan-month-actions";
import type { AgendaEntry } from "@/lib/study-loop/today";

/** A month of the schedule as far as it is known. After a failed reload the old data stays. */
export interface LoadedMonth {
  data: PlanMonth | null;
  error: string | null;
}

/**
 * The schedules of the months in `wanted` ("2026-12"), loaded once each and again whenever `version` changes, which it
 * does when the page's own plan was refreshed. The old data stays on show meanwhile.
 */
export function usePlanMonths(wanted: readonly string[], version: unknown) {
  const [months, setMonths] = useState<Record<string, LoadedMonth>>({});
  const [attempt, setAttempt] = useState(0);
  /** The version each month was last asked for at. */
  const asked = useRef(new Map<string, unknown>());
  const key = [...new Set(wanted)].sort().join();

  useEffect(() => {
    for (const month of key ? key.split(",") : []) {
      if (asked.current.has(month) && asked.current.get(month) === version) continue;
      asked.current.set(month, version);
      void loadPlanMonth(month)
        .catch(() => ({ ok: false as const, error: "The schedule didn\u2019t load. Check your connection and try again." }))
        .then((res) => {
          // Asked for again since, so a newer answer is on its way.
          if (asked.current.get(month) !== version) return;
          if (!res.ok) asked.current.delete(month);
          setMonths((all) => ({ ...all, [month]: res.ok ? { data: res.month, error: null } : { data: all[month]?.data ?? null, error: res.error } }));
        });
    }
  }, [key, version, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  /** Puts a day's new order in at once, until the month is loaded again. */
  const patch = useCallback((date: ISODate, agenda: AgendaEntry[]) => {
    setMonths((all) => {
      const month = monthOf(date);
      const data = all[month]?.data;
      if (!data) return all;
      return { ...all, [month]: { data: { ...data, days: data.days.map((d) => (d.date === date ? { date, agenda } : d)) }, error: null } };
    });
  }, []);

  return { months, retry, patch };
}
