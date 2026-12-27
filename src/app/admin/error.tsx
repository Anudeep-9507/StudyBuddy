"use client";

import { useEffect } from "react";
import { Button, EmptyState } from "@/components/ui";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <EmptyState icon="alert" title={"This page didn\u2019t load"} body="Nothing was changed. Check your connection and try again." action={<Button onClick={() => retry()}>Try again</Button>} />;
}
