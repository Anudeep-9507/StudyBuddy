"use client";

import { createContext, use, type ReactNode } from "react";
import type { Viewer } from "@/lib/auth/types";

const ViewerContext = createContext<Promise<Viewer> | null>(null);

/** Shares the signed-in student with Client Components. The layout passes the promise without awaiting it. */
export function ViewerProvider({ viewer, children }: { viewer: Promise<Viewer>; children: ReactNode }) {
  return <ViewerContext value={viewer}>{children}</ViewerContext>;
}

/** The signed-in student. Suspends until the session is read, so use it behind a <Suspense> boundary. */
export function useViewer(): Viewer {
  const viewer = use(ViewerContext);
  if (!viewer) throw new Error("useViewer must be used inside ViewerProvider");
  return use(viewer);
}
