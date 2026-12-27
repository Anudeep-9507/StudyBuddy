"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Dialog, Input, Modal } from "@/components/ui";
import { confirmEmail, deleteStudent, exportStudent, setSuspended, updateStudent } from "@/lib/admin/actions";
import type { AdminStudent } from "@/lib/admin/types";
import { reach } from "@/lib/study-loop/reach";
import { useRun } from "../../useRun";

type Who = Pick<AdminStudent, "id" | "name" | "username" | "roomName" | "email" | "confirmed" | "suspended" | "admin">;
type Ask = "confirm" | "suspend" | "delete";

/** What an admin can do with one account. Anything that reaches the student asks first. */
export function StudentActions({ student: s }: { student: Who }) {
  const { run, busy, show } = useRun();
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function download() {
    setSaving(true);
    const res = await reach(exportStudent(s.id));
    setSaving(false);
    if (!res.ok) return show({ tone: "danger", title: res.error });
    const url = URL.createObjectURL(new Blob([res.file], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `studybuddy-${s.username}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    show({ tone: "success", title: "Downloaded", body: "It holds their notes and history. Send it only to them." });
  }

  async function answer() {
    const was = ask;
    setAsk(null);
    if (was === "confirm") await run(confirmEmail(s.id), `${s.name} can log in now`);
    if (was === "suspend") await run(setSuspended(s.id, true), `${s.name} is suspended`);
    if (was === "delete" && (await run(deleteStudent(s.id), "Account deleted"))) router.replace("/admin/students");
  }

  const questions: Record<Ask, { title: string; body: string; yes: string; danger?: boolean }> = {
    confirm: {
      title: `Confirm ${s.email} by hand?`,
      body: "Do this when the email with the link didn\u2019t reach them and you know the address is theirs. They can log in straight away.",
      yes: "Confirm email",
    },
    suspend: {
      title: `Suspend ${s.name}?`,
      body: "They leave their study room, are logged out and can\u2019t log in. Nothing is deleted, and you can let them back in at any time.",
      yes: "Suspend",
      danger: true,
    },
    delete: {
      title: `Delete ${s.name}\u2019s account?`,
      body: `${s.email} and everything they added are deleted for good, along with rooms they created. This can\u2019t be undone. If they asked for a copy, download it first.`,
      yes: "Delete account",
      danger: true,
    },
  };
  const q = ask && questions[ask];

  return (
    <div className="ad-actions">
      {!s.confirmed && (
        <Button size="sm" onClick={() => setAsk("confirm")} disabled={busy}>
          Confirm email
        </Button>
      )}
      <Button size="sm" variant="soft" onClick={() => setEditing(true)} disabled={busy}>
        Edit names
      </Button>
      <Button size="sm" variant="soft" onClick={download} disabled={busy || saving}>
        {saving ? "Preparing\u2026" : "Download data"}
      </Button>
      {!s.admin && (
        <>
          {s.suspended ? (
            <Button size="sm" variant="soft" disabled={busy} onClick={() => run(setSuspended(s.id, false), `${s.name} can log in again`)}>
              Let back in
            </Button>
          ) : (
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsk("suspend")}>
              Suspend
            </Button>
          )}
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsk("delete")}>
            Delete account
          </Button>
        </>
      )}
      {q && <Dialog open title={q.title} body={q.body} confirmLabel={q.yes} tone={q.danger ? "danger" : "default"} onConfirm={answer} onCancel={() => setAsk(null)} />}
      <Modal open={editing} size="sm" title="Edit names" description="They see the change the next time a page loads." onClose={() => setEditing(false)}>
        <NamesForm student={s} onDone={() => setEditing(false)} />
      </Modal>
    </div>
  );
}

function NamesForm({ student: s, onDone }: { student: Who; onDone: () => void }) {
  const { show } = useRun();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    setBusy(true);
    const res = await reach(updateStudent(s.id, { name: text("name"), username: text("username"), roomName: text("roomName") }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    show({ tone: "success", title: "Names saved" });
    onDone();
  }
  return (
    <form className="ad-form" onSubmit={save}>
      <Input label="Name" name="name" defaultValue={s.name} maxLength={60} required autoComplete="off" />
      <Input label="Username" name="username" defaultValue={s.username} maxLength={24} required autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <Input label="Name in study rooms" name="roomName" defaultValue={s.roomName ?? ""} maxLength={24} autoComplete="off" hint="Empty means their first name." />
      {error && (
        <p className="ad-error" role="alert">
          {error}
        </p>
      )}
      <div className="ad-form-end sb-sheet-actions">
        <Button variant="ghost" className="sb-sheet-cancel" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" className="sb-sheet-main" disabled={busy}>
          {busy ? "Saving\u2026" : "Save"}
        </Button>
      </div>
    </form>
  );
}
