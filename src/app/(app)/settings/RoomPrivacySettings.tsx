"use client";

import { useEffect } from "react";
import { PrivacyControls, type RoomPrivacyData } from "@/components/rooms/PrivacyControls";
import { Card } from "@/components/ui";

/** The same choices as "What others see" in a room. */
export function RoomPrivacySettings(data: RoomPrivacyData) {
  // The link from elsewhere. This card arrives after the page, so the browser has stopped looking for it.
  useEffect(() => {
    if (window.location.hash === "#room-privacy") document.getElementById("room-privacy")?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div id="room-privacy" className="sl-anchor">
      <Card title="What others see in rooms" subtitle="It applies everywhere rooms show you, to study mates too. Changes show at once.">
        <PrivacyControls {...data} />
      </Card>
    </div>
  );
}
