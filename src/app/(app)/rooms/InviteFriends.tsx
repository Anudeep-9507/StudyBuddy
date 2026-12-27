"use client";

import { useState } from "react";
import { Avatar, Button, Icon } from "@/components/ui";
import { roomsApi } from "@/lib/rooms/api";
import type { StudyMate, StudyRoom } from "@/lib/rooms/types";

const DOING = { studying: "Studying now", break: "On a break", away: "Not studying now" } as const;

/** Who was invited where, so opening the form again still knows. The database lets them ask again after ten minutes. */
const asked = new Map<string, number>();
const AGAIN_MS = 10 * 60_000;
const remember = (key: string) => void asked.set(key, Date.now());
const wasAsked = (key: string) => Date.now() - (asked.get(key) ?? -AGAIN_MS) < AGAIN_MS;

/** Friends to invite to the room with one tap, and the link and code for everyone else. */
export function InviteFriends({ room, code, mates }: { room: StudyRoom; code: string; mates: StudyMate[] }) {
  const key = (id: string) => `${room.id} ${id}`;
  const [sent, setSent] = useState(() => new Set(mates.filter((m) => wasAsked(key(m.id))).map((m) => m.id)));
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  const here = (m: StudyMate) => m.roomId === room.id || room.members.some((p) => p.id === m.id);
  // Who is here already comes last; the rest as in Study mates, whoever is studying first.
  const list = [...mates].sort((a, b) => Number(here(a)) - Number(here(b)));

  async function invite(m: StudyMate) {
    setSending(m.id);
    setError(null);
    try {
      await roomsApi.inviteFriend(m.id);
      remember(key(m.id));
      setSent((s) => new Set(s).add(m.id));
    } catch (e) {
      setError(`${m.name}: ${(e as Error).message}`);
    } finally {
      setSending(null);
    }
  }

  async function copy(what: "link" | "code") {
    setError(null);
    try {
      await navigator.clipboard.writeText(what === "code" ? code : `${window.location.origin}/rooms?invite=${code}`);
      setCopied(what);
    } catch {
      setError("Your browser didn\u2019t allow copying. Select the code below instead.");
    }
  }

  return (
    <div className="rm-form">
      {list.length > 0 ? (
        <section className="rm-people is-first" aria-label="Your friends">
          <ul>
            {list.map((m) => (
              <li key={m.id}>
                <div className="rm-mate">
                  <Avatar name={m.name} src={m.avatarUrl ?? undefined} size="sm" />
                  <div className="st-min0">
                    <p className="rm-mate-name">{m.name}</p>
                    <p className="rm-mate-note">{here(m) ? "In this room" : DOING[m.state]}</p>
                  </div>
                </div>
                {!here(m) &&
                  (sent.has(m.id) ? (
                    <span className="rm-invited" role="status">
                      <Icon name="check" size={14} /> Invited
                    </span>
                  ) : (
                    <Button size="sm" variant="soft" disabled={sending !== null} aria-label={`Invite ${m.name}`} onClick={() => void invite(m)}>
                      Invite
                    </Button>
                  ))}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="rm-inv-line">Send your friends the link. They can join with it even if they{"\u2019"}re new to StudyBuddy.</p>
      )}
      {error && (
        <p role="alert" className="rm-error">
          <Icon name="alert" size={14} /> {error}
        </p>
      )}
      <section className={list.length > 0 ? "rm-people" : "rm-people is-first"} aria-label="Link and code">
        {list.length > 0 && <h3 className="rm-kicker">Or send a link</h3>}
        <p className="rm-code">{code}</p>
        <div className="rm-form-actions sb-sheet-actions">
          <Button className="sb-sheet-main" onClick={() => void copy("link")}>
            {copied === "link" ? "Link copied" : "Copy link"}
          </Button>
          <Button variant="soft" className="sb-sheet-main" onClick={() => void copy("code")}>
            {copied === "code" ? "Code copied" : "Copy code"}
          </Button>
        </div>
      </section>
    </div>
  );
}
