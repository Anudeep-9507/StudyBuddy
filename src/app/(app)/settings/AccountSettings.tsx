"use client";

import { Card } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";

/** Who is logged in. Logging out is under Advanced (AdvancedSettings.tsx). */
export function AccountSettings() {
  const viewer = useViewer();
  return <Card title="Account" subtitle={viewer.email ? `Logged in as ${viewer.email}` : `Logged in as ${viewer.name}`} />;
}
