"use client";

import { Button, Card } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { logOut } from "../../(auth)/actions";

/** Who is logged in, and the way out. */
export function AccountSettings() {
  const viewer = useViewer();
  return (
    <Card
      title="Account"
      subtitle={viewer.email ? `Logged in as ${viewer.email}` : `Logged in as ${viewer.name}`}
      action={
        <form action={logOut}>
          <Button type="submit" variant="danger" size="sm">
            Log out
          </Button>
        </form>
      }
    />
  );
}
