"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { deleteAccount } from "../../(auth)/actions";
import { Goodbye } from "./Goodbye";
import type { Together } from "./goodbye-lines";

/** Deletes the account after one question, which a tearful Buddy asks (Goodbye.tsx). The last row under Advanced. */
export function DeleteAccount({ together }: { together: Together }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      // Goes to the home page when it works, so only a failure comes back.
      const res = await deleteAccount();
      setError(res.error);
    } catch {
      setError("That didn\u2019t go through. Check your connection and try again.");
    }
    setBusy(false);
    setAsking(false);
  };

  return (
    <div className="sl-advanced-row">
      <div>
        <p className="sl-advanced-name">Delete account</p>
        <p className="sb-card-subtitle">Removes your account and everything in it.</p>
      </div>
      <Button variant="danger" size="sm" aria-haspopup="dialog" disabled={busy} onClick={() => setAsking(true)}>
        {busy ? "Deleting\u2026" : "Delete account"}
      </Button>
      {error && (
        <p role="alert" className="sl-goal-error">
          {error}
        </p>
      )}
      {asking && <Goodbye together={together} leaving={busy} onStay={() => setAsking(false)} onLeave={() => void remove()} />}
    </div>
  );
}
