"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useToaster } from "@/components/study-loop/Toaster";
import { Avatar, Button, Dialog, Icon, Input, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { matesApi, usernameProblem } from "@/lib/rooms/api";
import { readRequests } from "@/lib/rooms/reads";
import type { FriendRequest, StudyMate } from "@/lib/rooms/types";
import { createClient } from "@/lib/supabase/client";

const RING = { studying: "studying", break: "break", away: "away" } as const;
const DOT = { studying: "is-focus", break: "is-break", away: "is-offline" } as const;

/** What a mate is doing, and where when it is a room the student may see. */
function mateNote(m: StudyMate): string {
  const today = `${formatMinutes(m.minutesToday)} today`;
  const where = m.roomName ? ` in ${m.roomName}` : m.inRoom ? " in a private room" : "";
  if (m.state === "break") return `On break${where}`;
  if (m.state === "studying") return m.subject ? `${m.subject} \u00b7 ${today}` : where ? `Studying${where}` : `Studying \u00b7 ${today}`;
  return m.minutesToday > 0 ? `Not studying now \u00b7 ${today}` : "Not studying now";
}

/** Friends, who is studying right now, and the way to add them. */
export function MatesCard({
  viewer,
  mates,
  firstRequests,
  myRoomId,
  busy,
  onJoin,
  onChanged,
}: {
  viewer: { id: string; username: string | null };
  mates: StudyMate[];
  firstRequests: FriendRequest[];
  myRoomId: string | null;
  busy: boolean;
  onJoin: (roomId: string) => void;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setRequests] = useState(firstRequests);
  const [username, setUsername] = useState(viewer.username);

  const reload = useCallback(async () => {
    try {
      setRequests(await readRequests(createClient(), viewer.id));
    } catch {
      // The list on screen stays; the next change or visit reads it again.
    }
  }, [viewer.id]);
  // Requests arrive without a message, so look when the student comes back to the page or opens the list.
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [reload]);

  // A request the other person just accepted: they are in the list of friends already.
  const requests = loaded.filter((r) => !mates.some((m) => m.id === r.person.id));
  const studying = mates.filter((m) => m.state !== "away").length;
  const waiting = requests.filter((r) => r.incoming).length;
  return (
    <section className="rm-card rm-mates" aria-label="Study mates">
      <div className="rm-row">
        <h2 className="rm-card-title rm-sm">Study mates</h2>
        {mates.length > 0 && <span className="rm-meta">{studying} studying now</span>}
      </div>
      {mates.length === 0 ? (
        <p className="rm-mate-empty">Add friends to see when they{"\u2019"}re studying and join them.</p>
      ) : (
        <ul>
          {mates.map((m) => (
            <li key={m.id}>
              <div className="rm-mate">
                <Avatar name={m.name} src={m.avatarUrl ?? undefined} size="sm" presence={RING[m.state]} />
                <div className="st-min0">
                  <p className="rm-mate-name">{m.name}</p>
                  <p className="rm-mate-note" title={mateNote(m)}>
                    {mateNote(m)}
                  </p>
                </div>
              </div>
              {m.roomId && m.roomId !== myRoomId ? (
                <button type="button" className="rm-join" disabled={busy} aria-label={`Join ${m.name} in ${m.roomName}`} onClick={() => onJoin(m.roomId!)}>
                  Join
                </button>
              ) : (
                <span className={`rm-dot ${DOT[m.state]}`} aria-hidden="true" />
              )}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="rm-note-btn"
        onClick={() => {
          setOpen(true);
          void reload();
        }}
      >
        {waiting ? `${waiting} friend ${waiting === 1 ? "request" : "requests"}` : mates.length ? "Manage friends" : "Add a friend"}
      </button>

      <Modal open={open} title="Friends" description="Friends see your name, what you're studying and today's focus time." size="sm" onClose={() => setOpen(false)}>
        <Friends
          viewerId={viewer.id}
          username={username}
          mates={mates}
          requests={requests}
          onUsername={setUsername}
          onChanged={async () => void (await Promise.all([reload(), onChanged()]))}
        />
      </Modal>
    </section>
  );
}

function Friends({
  viewerId,
  username,
  mates,
  requests,
  onUsername,
  onChanged,
}: {
  viewerId: string;
  username: string | null;
  mates: StudyMate[];
  requests: FriendRequest[];
  onUsername: (username: string) => void;
  onChanged: () => Promise<void>;
}) {
  const toaster = useToaster();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ at: "me" | "add" | "list"; text: string } | null>(null);
  const [mine, setMine] = useState<string | null>(username === null ? "" : null);
  const [theirs, setTheirs] = useState("");
  const [removing, setRemoving] = useState<StudyMate | null>(null);

  async function run<T>(at: "me" | "add" | "list", change: () => Promise<T>, done: (result: T) => string) {
    setBusy(true);
    setError(null);
    try {
      const result = await change();
      toaster.show({ tone: "success", title: done(result) });
      await onChanged();
      return true;
    } catch (e) {
      setError({ at, text: (e as Error).message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveMine(e: FormEvent) {
    e.preventDefault();
    const name = (mine ?? "").trim().replace(/^@/, "").toLowerCase();
    const wrong = usernameProblem(name);
    if (wrong) return setError({ at: "me", text: wrong });
    if (await run("me", () => matesApi.setUsername(viewerId, name), () => "Username saved.")) {
      onUsername(name);
      setMine(null);
    }
  }

  async function ask(e: FormEvent) {
    e.preventDefault();
    const name = theirs.trim().replace(/^@/, "");
    if (name && (await run("add", () => matesApi.ask(name), (who) => `Request sent to ${who}.`))) setTheirs("");
  }

  const errorAt = (at: "me" | "add") => (error?.at === at ? error.text : undefined);
  return (
    <div className="rm-form">
      <form className="rm-inline" onSubmit={ask}>
        <Input
          label={"Friend\u2019s username"}
          value={theirs}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={errorAt("add")}
          onChange={(e) => setTheirs(e.target.value)}
        />
        <Button type="submit" disabled={busy || !theirs.trim()}>
          Send request
        </Button>
      </form>

      {mine === null ? (
        <div className="rm-row">
          <p className="rm-handle">
            Your username is <strong>{username}</strong>
          </p>
          <Button size="sm" variant="ghost" onClick={() => setMine(username ?? "")}>
            Change
          </Button>
        </div>
      ) : (
        <form className="rm-inline" onSubmit={saveMine}>
          <Input
            label="Your username"
            hint="Friends type this to find you."
            value={mine}
            maxLength={24}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            error={errorAt("me")}
            onChange={(e) => setMine(e.target.value)}
          />
          <Button type="submit" variant="soft" disabled={busy || !mine.trim()}>
            Save
          </Button>
        </form>
      )}

      {requests.length > 0 && (
        <section className="rm-people" aria-label="Friend requests">
          <h3 className="rm-kicker">Requests</h3>
          <ul>
            {requests.map((r) => (
              <li key={r.id}>
                <div className="rm-mate">
                  <Avatar name={r.person.name} src={r.person.avatarUrl ?? undefined} size="sm" />
                  <div className="st-min0">
                    <p className="rm-mate-name">{r.person.name}</p>
                    <p className="rm-mate-note">{r.incoming ? (r.person.username ?? "Wants to study with you") : "Waiting for an answer"}</p>
                  </div>
                </div>
                <div className="rm-people-actions">
                  {r.incoming && (
                    <Button size="sm" disabled={busy} aria-label={`Accept ${r.person.name}`} onClick={() => void run("list", () => matesApi.accept(r.id), () => `You and ${r.person.name} are friends.`)}>
                      Accept
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`${r.incoming ? "Decline" : "Cancel request to"} ${r.person.name}`}
                    onClick={() => void run("list", () => matesApi.drop(r.id), () => (r.incoming ? "Request declined." : "Request cancelled."))}
                  >
                    {r.incoming ? "Decline" : "Cancel"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mates.length > 0 && (
        <section className="rm-people" aria-label="Your friends">
          <h3 className="rm-kicker">Your friends</h3>
          <ul>
            {mates.map((m) => (
              <li key={m.id}>
                <div className="rm-mate">
                  <Avatar name={m.name} src={m.avatarUrl ?? undefined} size="sm" />
                  <p className="rm-mate-name">{m.name}</p>
                </div>
                <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${m.name}`} onClick={() => setRemoving(m)}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error?.at === "list" && (
        <p role="alert" className="rm-error">
          <Icon name="alert" size={14} /> {error.text}
        </p>
      )}

      <Dialog
        open={removing !== null}
        title={`Remove ${removing?.name}?`}
        body="You stop seeing each other's study status. Either of you can send a new request."
        cancelLabel="Keep friend"
        confirmLabel="Remove friend"
        tone="danger"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const mate = removing;
          setRemoving(null);
          if (mate) void run("list", () => matesApi.remove(viewerId, mate.id), () => `${mate.name} removed.`);
        }}
      />
    </div>
  );
}
