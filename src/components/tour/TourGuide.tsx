"use client";

import dynamic from "next/dynamic";
import { useTour } from "@/lib/tour/state";

/** Offline, or after a new version replaced the files this page knows: no tour until the page is loaded again, but the rest works on. */
const NoTour = () => null;
const TourStage = dynamic(() => import("./TourStage").then((m) => m.TourStage, () => NoTour), { ssr: false });

/** Buddy's tour of the app. Sits in the app shell so it carries on from page to page; loads only when asked for. */
export function TourGuide() {
  const tour = useTour();
  return tour && <TourStage tour={tour} />;
}
