"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CopyUsername, USERNAME_HINT } from "@/components/profile/username";
import { useToaster } from "@/components/study-loop/Toaster";
import { Avatar, Button, Dialog, EmptyState, Icon, Input, Modal } from "@/components/ui";
import { formatMinutes } from "@/lib/format";
import { matesApi } from "@/lib/rooms/api";
import { readRequests } from "@/lib/rooms/reads";
import type { FriendProfile, FriendRequest, StudyMate } from "@/lib/rooms/types";
import { createClient } from "@/lib/supabase/client";

const RING = { studying: "studying", break: "break", away: "away" } as const;
const DOT = { studying: "is-focus", break: "is-break", away: "is-offline" } as const;

/** What a mate is doing, and where when it is a room the student may see. */
function mateNote(m: StudyMate): string {
  // Null when they keep it to themselves.
  const today = m.minutesToday === null ? null : `${formatMinutes(m.minutesToday)} today`;
  const where = m.roomName ? ` in ${m.roomName}` : m.inRoom ? " in a private room" : "";
  if (m.state === "break") return `On break${where}`;
  if (m.state === "studying") return m.subject || !where ? [m.subject ?? "Studying", today].filter(Boolean).join(" \u00b7 ") : `Studying${where}`;
  return m.minutesToday ? `Not studying now \u00b7 ${today}` : "Not studying now";
}

/** Friends, who is studying right now, and the way to add them. */
export function MatesCard({
  viewer,
  mates,
  firstRequests,
  myRoomId,
  busy,
  commonRooms,
  onJoin,
  onChanged,
}: {
  viewer: { id: string; username: string };
  mates: StudyMate[];
  firstRequests: FriendRequest[];
  myRoomId: string | null;
  busy: boolean;
  /** Nobody joins these with a button. */
  commonRooms: string[];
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
  // The lobby reads the friends again when a request is sent or answered; the requests go with them.
  const seen = useRef(mates);
  useEffect(() => {
    if (seen.current === mates) return;
    seen.current = mates;
    void reload();
  }, [mates, reload]);

  // A request the other person just accepted: they are in the list of friends already.
  const requests = loaded.filter((r) => !mates.some((m) => m.id === r.person.id));
  const studying = mates.filter((m) => m.state === "studying").length;
  const waiting = requests.filter((r) => r.incoming).length;
  return (
    <section className="rm-card rm-mates" aria-label="Study mates">
      <div className="rm-row">
        <h2 className="rm-card-title rm-sm">Study mates</h2>
        {mates.length > 0 && <span className="rm-meta">{studying} studying now</span>}
      </div>
      {mates.length === 0 ? (
        <EmptyState
          compact
          icon="users"
          title="No study mates yet"
          body={
            <>
              Add friends to see when they{"\u2019"}re studying and join them. They can find you as <strong>@{username}</strong>.
            </>
          }
        />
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
              {m.roomId && m.roomId !== myRoomId && !commonRooms.includes(m.roomId) ? (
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

      <Modal open={open} title="Friends" description={
          <>
            Friends see your name, what you{"\u2019"}re studying and today{"\u2019"}s focus time. <Link href="/settings#room-privacy">Change what they see</Link>
          </>
        } size="sm" onClose={() => setOpen(false)}>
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
  username: string;
  mates: StudyMate[];
  requests: FriendRequest[];
  onUsername: (username: string) => void;
  onChanged: () => Promise<void>;
}) {
  const toaster = useToaster();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ at: "me" | "add" | "list"; text: string } | null>(null);
  /** What is typed while they change their username. */
  const [mine, setMine] = useState<string | null>(null);
  const [theirs, setTheirs] = useState("");
  /** The person that username belongs to, to check before asking them. */
  const [found, setFound] = useState<FriendProfile | null>(null);
  const [removing, setRemoving] = useState<StudyMate | null>(null);

  async function run<T>(at: "me" | "add" | "list", change: () => Promise<T>, done?: (result: T) => string) {
    setBusy(true);
    setError(null);
    try {
      const result = await change();
      if (done) {
        toaster.show({ tone: "success", title: done(result) });
        await onChanged();
      }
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
    const saved = await run("me", async () => onUsername(await matesApi.setUsername(viewerId, mine ?? "")), () => "Username saved.");
    if (saved) setMine(null);
  }

  function find(e: FormEvent) {
    e.preventDefault();
    if (theirs.trim()) void run("add", async () => setFound(await matesApi.find(viewerId, theirs)));
  }

  async function ask(person: FriendProfile) {
    if (!(await run("add", () => matesApi.ask(person), () => `Request sent to ${person.name}.`))) return;
    setFound(null);
    setTheirs("");
  }

  /** Accepts, declines or takes back a request. The bell counts those too. */
  async function answer(change: () => Promise<void>, done: string) {
    if (await run("list", change, () => done)) router.refresh();
  }

  const errorAt = (at: "me" | "add") => (error?.at === at ? error.text : undefined);
  const request = found && requests.find((r) => r.person.id === found.id);
  return (
    <div className="rm-form">
      {mine === null ? (
        <div className="rm-handle">
          <div className="st-min0">
            <p className="rm-kicker">Your username</p>
            <p className="rm-handle-name">@{username}</p>
          </div>
          <div className="rm-people-actions">
            <CopyUsername username={username} />
            <Button size="sm" variant="ghost" aria-label="Change your username" onClick={() => setMine(username)}>
              Change
            </Button>
          </div>
        </div>
      ) : (
        <form className="rm-inline" onSubmit={saveMine}>
          <Input
            label="Your username"
            hint={USERNAME_HINT}
            value={mine}
            maxLength={25}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            error={errorAt("me")}
            autoFocus
            onChange={(e) => setMine(e.target.value)}
          />
          <Button type="submit" variant="soft" disabled={busy || !mine.trim()}>
            Save
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setMine(null);
              setError(null);
            }}
          >
            Cancel
          </Button>
        </form>
      )}

      <form className="rm-inline" onSubmit={find}>
        <Input
          label="Add a friend by username"
          value={theirs}
          placeholder="maya4821"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={errorAt("add")}
          data-autofocus
          onChange={(e) => {
            setTheirs(e.target.value);
            setFound(null);
          }}
        />
        <Button type="submit" variant={found ? "soft" : "primary"} disabled={busy || !theirs.trim()}>
          Find
        </Button>
      </form>
      {found && (
        <section className="rm-found" aria-label="Person found" aria-live="polite">
          <Person person={found} note={`@${found.username}`} />
          {mates.some((m) => m.id === found.id) ? (
            <span className="rm-meta">Already friends</span>
          ) : request?.incoming ? (
            <span className="rm-meta">Asked you, see below</span>
          ) : request ? (
            <span className="rm-meta">Request sent</span>
          ) : (
            <Button size="sm" disabled={busy} onClick={() => void ask(found)}>
              Send request
            </Button>
          )}
        </section>
      )}

      {requests.length > 0 && (
        <section className="rm-people" aria-label="Friend requests">
          <h3 className="rm-kicker">Requests</h3>
          <ul>
            {requests.map((r) => (
              <li key={r.id}>
                <Person person={r.person} note={r.incoming ? `@${r.person.username}` : "Waiting for an answer"} />
                <div className="rm-people-actions">
                  {r.incoming && (
                    <Button size="sm" disabled={busy} aria-label={`Accept ${r.person.name}`} onClick={() => void answer(() => matesApi.accept(r.id), `You and ${r.person.name} are friends.`)}>
                      Accept
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`${r.incoming ? "Decline" : "Cancel request to"} ${r.person.name}`}
                    onClick={() => void answer(() => matesApi.drop(r.id), r.incoming ? "Request declined." : "Request cancelled.")}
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
      {!mates.length && !requests.length && !found && <EmptyState compact icon="users" title="No friends yet" body={"Send a request with their username. Friends and requests show up here."} />}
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

function Person({ person, note }: { person: FriendProfile; note: string }) {
  return (
    <div className="rm-mate">
      <Avatar name={person.name} src={person.avatarUrl ?? undefined} size="sm" />
      <div className="st-min0">
        <p className="rm-mate-name">{person.name}</p>
        <p className="rm-mate-note">{note}</p>
      </div>
    </div>
  );
}
