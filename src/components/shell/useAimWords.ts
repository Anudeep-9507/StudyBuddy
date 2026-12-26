"use client";

import { aimWords, type AimWords } from "@/lib/aim-words";
import { useViewer } from "./ViewerProvider";

/** The app's words for what this person is working towards. Suspends like useViewer, so use it behind <Suspense>. */
export function useAimWords(): AimWords {
  return aimWords(useViewer().aim);
}
