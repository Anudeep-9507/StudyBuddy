"use client";

import { useState } from "react";
import { useRun } from "@/app/admin/useRun";
import { Button, SettingRow } from "@/components/ui";
import { showDemoPeople } from "@/lib/admin/actions";
import { DEMO_PEOPLE } from "@/lib/rooms/demo";

/** Simulated people in The Common Room, for everyone. Only in the Admin card. */
export function DemoSettings({ shown }: { shown: boolean }) {
  const [on, setOn] = useState(shown);
  const { run, busy } = useRun();
  async function set(next: boolean) {
    if (next !== on && (await run(showDemoPeople(next), next ? "Everyone sees the demo people now." : "The demo people are gone."))) setOn(next);
  }
  return (
    <SettingRow
      id="demo-people"
      label="Demo people in The Common Room"
      hint={`On shows every student ${DEMO_PEOPLE.min} to ${DEMO_PEOPLE.max} simulated people, a different number each day.`}
    >
      <div className="sb-option-row">
        <Button variant="ghost" size="sm" selected={on} disabled={busy} onClick={() => void set(true)}>
          On
        </Button>
        <Button variant="ghost" size="sm" selected={!on} disabled={busy} onClick={() => void set(false)}>
          Off
        </Button>
      </div>
    </SettingRow>
  );
}
