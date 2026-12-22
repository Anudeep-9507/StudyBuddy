"use client";

import dynamic from "next/dynamic";
import { useTour } from "@/lib/tour/state";

const TourStage = dynamic(() => import("./TourStage").then((m) => m.TourStage), { ssr: false });

/** Buddy's tour of the app. Sits in the app shell so it carries on from page to page; loads only when asked for. */
export function TourGuide() {
  const tour = useTour();
  return tour && <TourStage tour={tour} />;
}
