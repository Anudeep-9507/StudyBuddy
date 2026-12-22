"use client";

import { Button, Card } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { signOut } from "../../(auth)/actions";

/** Who is signed in, and the way out. */
export function AccountSettings() {
  const viewer = useViewer();
  return (
    <Card
      title="Account"
      subtitle={viewer.email ? `Signed in as ${viewer.email}` : `Signed in as ${viewer.name}`}
      action={
        <form action={signOut}>
          <Button type="submit" variant="danger" size="sm">
            Sign out
          </Button>
        </form>
      }
    />
  );
}
