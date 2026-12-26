"use client";

import { useState } from "react";
import { showToast } from "@/components/study-loop/Toaster";
import { Button, Icon } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { roomsApi } from "@/lib/rooms/api";
import { roomStore, useRoom } from "@/lib/rooms/store";
import { isOutside } from "@/lib/study-loop/streak";
import { readStreak, useStreak } from "@/lib/study-loop/streak-store";

/** Says that the focus on the timer doesn't count for the streak, because they turned the automatic seat off, with a way in. */
export function OutsideNote() {
  const { id } = useViewer();
  const { room } = useRoom();
  const streak = useStreak()?.streak;
  const [busy, setBusy] = useState(false);
  if (room || !isOutside(streak)) return null;

  async function turnOn() {
    setBusy(true);
    try {
      await roomsApi.setAuto(id, true);
      await roomStore.joinAny();
      await readStreak();
    } catch (e) {
      showToast({ tone: "danger", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sb-outside" role="status">
      <Icon name="flame" size={16} />
      <p>&ldquo;Focus in a study room&rdquo; is off, so this doesn&rsquo;t count for your streak.</p>
      <Button size="sm" variant="soft" disabled={busy} onClick={() => void turnOn()}>
        Turn it on
      </Button>
    </div>
  );
}
