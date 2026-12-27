"use client";

import { useState } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import type { AdminResult } from "@/lib/admin/actions";
import { reach } from "@/lib/study-loop/reach";

/** Runs one admin action at a time and says how it went. Resolves to whether it worked. */
export function useRun() {
  const { show } = useToaster();
  const [busy, setBusy] = useState(false);
  async function run(action: Promise<AdminResult>, done: string): Promise<boolean> {
    setBusy(true);
    const res = await reach(action);
    setBusy(false);
    show(res.ok ? { tone: "success", title: done } : { tone: "danger", title: res.error });
    return res.ok;
  }
  return { run, busy, show };
}
