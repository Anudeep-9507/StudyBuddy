"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CopyUsername, USERNAME_HINT } from "@/components/profile/username";
import { useViewer } from "@/components/shell/ViewerProvider";
import { useToaster } from "@/components/study-loop/Toaster";
import { Button, Card, Input, Modal } from "@/components/ui";
import { matesApi } from "@/lib/rooms/api";

/** The name friends find them by. Everyone is given one; here it can be changed. */
export function UsernameSettings() {
  const viewer = useViewer();
  const toaster = useToaster();
  const router = useRouter();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setText(null);
    setError(null);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const username = await matesApi.setUsername(viewer.id, text ?? "");
      close();
      toaster.show({ tone: "success", title: `Friends can find you as @${username}.` });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Username"
      subtitle={`@${viewer.username}. Friends add you with it in Rooms.`}
      action={
        <span className="sl-toast-actions">
          <CopyUsername username={viewer.username} />
          <Button variant="soft" size="sm" aria-haspopup="dialog" aria-label="Change your username" onClick={() => setText(viewer.username)}>
            Change
          </Button>
        </span>
      }
    >
      <Modal open={text !== null} title="Change your username" description="Your old one stops working. Friends you already have stay." size="sm" onClose={close}>
        <form className="sl-goal-form" onSubmit={(e) => void save(e)}>
          <Input
            label="Username"
            hint={USERNAME_HINT}
            value={text ?? ""}
            maxLength={25}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            error={error ?? undefined}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="sl-goal-actions sb-sheet-actions">
            <Button type="submit" size="sm" className="sb-sheet-main" disabled={busy || !text?.trim()}>
              Save username
            </Button>
            <Button size="sm" variant="ghost" className="sb-sheet-cancel" onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
