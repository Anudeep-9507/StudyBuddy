"use client";

import { Avatar } from "@/components/ui/Avatar";
import { useViewer } from "./ViewerProvider";

export function ViewerAvatar() {
  const viewer = useViewer();
  return <Avatar name={viewer.name} src={viewer.avatarUrl} size="md" />;
}
