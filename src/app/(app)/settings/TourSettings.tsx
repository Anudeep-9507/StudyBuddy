"use client";

import { Button, Card } from "@/components/ui";
import { startTour } from "@/lib/tour/state";

/** Buddy's tour, any time after the first day. */
export function TourSettings() {
  return (
    <Card
      title="Tour of StudyBuddy"
      subtitle="Buddy shows you around in about a minute."
      action={
        <Button variant="soft" size="sm" icon="sparkle" onClick={() => startTour("settings")}>
          Take the tour
        </Button>
      }
    />
  );
}
