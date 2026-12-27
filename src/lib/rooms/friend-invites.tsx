"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { showToast } from "@/components/study-loop/Toaster";
import { focusState, useSharedFocus } from "@/lib/study-loop/focus-store";
import { createClient } from "@/lib/supabase/client";
import { openChannel } from "./channel";
import { readFriendInvites } from "./reads";
import { useRoom } from "./store";
import { inviteHref, type FriendInvite } from "./types";

/**
 * The rooms friends invite the student to, on every screen. A new one says so, except during focus: then it waits in the
 * bell. Also returns a way to look again, since an invite ends when its sender leaves the room.
 */
export function useFriendInvites(viewerId: string, first: FriendInvite[]): [FriendInvite[], () => Promise<void>] {
  const [invites, setInvites] = useState(first);
  const known = useRef(new Set(first.map((i) => i.id)));
  const focus = useSharedFocus();
  const deep = useRef(false);
  useEffect(() => {
    deep.current = focus !== null && focusState(focus).phase === "focus";
  });

  const read = useCallback(async () => {
    const now = await readFriendInvites(createClient());
    const fresh = now.find((i) => !known.current.has(i.id));
    known.current = new Set(now.map((i) => i.id));
    setInvites(now);
    if (!fresh || deep.current) return;
    showToast({
      tone: "info",
      title: `${fresh.from} invites you to ${fresh.room}`,
      action: (
        <Link href={inviteHref(fresh)} className="st-link">
          See invite
        </Link>
      ),
    });
  }, []);

  useEffect(() => {
    const channel = openChannel(`person:${viewerId}`, {}, (ch) => ch.on("broadcast", { event: "invites" }, () => void read()), (joined) => joined && void read());
    const look = () => document.visibilityState === "visible" && void read();
    document.addEventListener("visibilitychange", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      channel.close();
    };
  }, [viewerId, read]);

  // Taking a seat answers the invite to that room.
  const seat = useRoom().room?.id;
  const before = useRef(seat);
  useEffect(() => {
    if (before.current === seat) return;
    before.current = seat;
    void read();
  }, [seat, read]);

  return [invites, read];
}
