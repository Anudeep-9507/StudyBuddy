"use client";

import { useId, useState } from "react";
import { Button, Card, Icon } from "@/components/ui";
import { logOut } from "../../(auth)/actions";
import { DeleteAccount } from "./DeleteAccount";
import type { Together } from "./goodbye-lines";

/** Leaving: log out and delete account, last under Account and closed until asked for. Both buttons are red (Anudeep). */
export function AdvancedSettings({ together }: { together: Together }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <Card className="sl-advanced">
      <h3 className="sb-card-title">
        <button type="button" className="sl-advanced-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
          <span>
            Advanced
            <span className="sb-card-subtitle">Log out or delete your account.</span>
          </span>
          <Icon name="down" size={20} />
        </button>
      </h3>
      <div id={bodyId} hidden={!open}>
        <div className="sl-advanced-row">
          <div>
            <p className="sl-advanced-name">Log out</p>
            <p className="sb-card-subtitle">Logs you out on every device.</p>
          </div>
          <form action={logOut}>
            <Button type="submit" variant="danger" size="sm">
              Log out
            </Button>
          </form>
        </div>
        <DeleteAccount together={together} />
      </div>
    </Card>
  );
}
