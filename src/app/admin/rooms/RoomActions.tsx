"use client";

import { useState, type FormEvent } from "react";
import { Button, Dialog, Input, Modal } from "@/components/ui";
import { closeRoom, renameRoom } from "@/lib/admin/actions";
import { useRun } from "../useRun";

/** Renaming (public rooms only) and closing a room someone made. */
export function RoomActions({ room: r }: { room: { id: string; name: string | null; host: string | null; seated: number } }) {
  const { run, busy } = useRun();
  const [open, setOpen] = useState<"rename" | "close" | null>(null);
  const label = r.name ?? `${r.host ?? "someone"}\u2019s private room`;

  async function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (await run(renameRoom(r.id, name), "Room renamed")) setOpen(null);
  }

  return (
    <div className="ad-list-actions">
      {r.name !== null && (
        <Button size="sm" variant="soft" disabled={busy} onClick={() => setOpen("rename")} aria-label={`Rename ${label}`}>
          Rename
        </Button>
      )}
      <Button size="sm" variant="danger" disabled={busy} onClick={() => setOpen("close")} aria-label={`Close ${label}`}>
        Close
      </Button>
      {open === "close" && (
        <Dialog
          open
          title={`Close ${label}?`}
          body={`${r.seated ? `${r.seated === 1 ? "The person" : `The ${r.seated} people`} inside will have to leave. ` : ""}The room is gone for good. Study time stays.`}
          confirmLabel="Close room"
          tone="danger"
          onCancel={() => setOpen(null)}
          onConfirm={() => {
            setOpen(null);
            void run(closeRoom(r.id), "Room closed");
          }}
        />
      )}
      <Modal open={open === "rename"} size="sm" title="Rename room" description="Everyone in the room sees the new name at once." onClose={() => setOpen(null)}>
        <form className="ad-form" onSubmit={rename}>
          <Input label="Name" name="name" defaultValue={r.name ?? ""} maxLength={40} required autoComplete="off" />
          <div className="ad-form-end sb-sheet-actions">
            <Button variant="ghost" className="sb-sheet-cancel" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button type="submit" className="sb-sheet-main" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
