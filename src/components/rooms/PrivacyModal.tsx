"use client";

import { useCallback, useEffect, useState } from "react";
import { useViewer } from "@/components/shell/ViewerProvider";
import { Button, EmptyState, Modal, Skeleton } from "@/components/ui";
import { readBlocked, readPrivacy } from "@/lib/rooms/reads";
import { createClient } from "@/lib/supabase/client";
import { PrivacyControls, type RoomPrivacyData } from "./PrivacyControls";

/** What others see of you, changed without leaving the room. */
export function PrivacyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title="What others see" description="It applies in every room. Changes save and show at once." className="sb-privacy" onClose={onClose}>
      <Loaded />
      <div className="sb-sheet-actions sb-privacy-done">
        <Button className="sb-sheet-main" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}

/** Read each time it opens: the choices may have changed in Settings or on another device. */
function Loaded() {
  const { id, name } = useViewer();
  const [data, setData] = useState<RoomPrivacyData | "failed" | null>(null);
  const read = useCallback(async () => {
    const supabase = createClient();
    try {
      const [initial, firstBlocked] = await Promise.all([readPrivacy(supabase, id), readBlocked(supabase)]);
      setData({ viewer: { id, name }, initial, firstBlocked });
    } catch {
      setData("failed");
    }
  }, [id, name]);
  useEffect(() => {
    void Promise.resolve().then(read);
  }, [read]);

  if (data === null) return <Skeleton lines={6} label="Loading what others see" />;
  if (data === "failed")
    return (
      <EmptyState
        icon="alert"
        title={"Your choices didn\u2019t load"}
        body="Check your connection and try again."
        action={
          <Button variant="soft" onClick={() => void read()}>
            Try again
          </Button>
        }
      />
    );
  return <PrivacyControls {...data} />;
}
