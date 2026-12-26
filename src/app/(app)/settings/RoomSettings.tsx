"use client";

import { useState } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card, Dialog } from "@/components/ui";
import { roomsApi } from "@/lib/rooms/api";
import { roomStore, useRoom } from "@/lib/rooms/store";
import type { Streak } from "@/lib/study-loop/streak";
import { readStreak, useStreak } from "@/lib/study-loop/streak-store";

/** Whether starting the focus timer seats them in a study room. Without a room, focus doesn't count for the streak. */
export function RoomSettings({ initial }: { initial: Streak }) {
  const { id } = useViewer();
  const toaster = useToaster();
  const streak = useStreak()?.streak ?? initial;
  const { room } = useRoom();
  const inPublic = room?.privacy === "public";
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const on = streak.autoRoom !== false;

  async function set(next: boolean) {
    setAsking(false);
    setBusy(true);
    try {
      await roomsApi.setAuto(id, next);
      // The one way out of a public room.
      if (!next && inPublic) await roomStore.leave();
      await readStreak();
      toaster.show({ tone: "success", title: next ? "You\u2019ll join a room when you focus" : "You won\u2019t join a room by yourself any more" });
    } catch (e) {
      toaster.show({ tone: "danger", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Focus in a study room"
      subtitle={on ? "Starting your timer keeps you in the room you\u2019re in, or seats you in The Common Room. That time keeps your streak alive." : "Off. Your focus counts for your streak only when you join a room yourself."}
      action={
        <div className="sb-option-row">
          <Button variant="ghost" size="sm" selected={on} disabled={busy} onClick={() => !on && void set(true)}>
            On
          </Button>
          <Button variant="ghost" size="sm" selected={!on} disabled={busy} onClick={() => on && setAsking(true)}>
            Off
          </Button>
        </div>
      }
    >
      <Dialog
        open={asking}
        title="Stop joining a room when you focus?"
        body={`${room && inPublic ? `You\u2019ll leave ${room.name}. ` : ""}Time outside a study room doesn\u2019t count for your streak, even after your full study time.`}
        cancelLabel="Keep it on"
        confirmLabel="Turn off"
        tone="danger"
        onCancel={() => setAsking(false)}
        onConfirm={() => void set(false)}
      />
    </Card>
  );
}
