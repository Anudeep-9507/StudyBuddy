"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export const USERNAME_HINT = "3 to 24 letters, numbers or underscores.";

/** Copies the student's username, to send to a friend. */
export function CopyUsername({ username }: { username: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(username);
      setCopied(username);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <Button size="sm" variant="soft" aria-label="Copy your username" onClick={() => void copy()}>
      <span aria-live="polite">{failed ? "Can\u2019t copy" : copied === username ? "Copied" : "Copy"}</span>
    </Button>
  );
}
