"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { AuthCard } from "./AuthCard";

/** Shown in place of the form when it couldn't be sent, such as without a connection. */
export default function AuthError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AuthCard title="That didn&rsquo;t go through" lead="Check your connection and try again." mood="curious">
      <Button fullWidth onClick={() => retry()}>
        Try again
      </Button>
    </AuthCard>
  );
}
