"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { serverClock } from "@/lib/study-loop/clock";
import { openChannel } from "./channel";
import { readDemo, readDirectory, readMates } from "./reads";
import type { RoomListing, StudyMate } from "./types";

export interface Lobby {
  /** Null while the first read is on its way. */
  rooms: RoomListing[] | null;
  mates: StudyMate[] | null;
  /** The simulated people are on (demo.ts). */
  demo: boolean;
  /** The last read failed. What is shown may be old. */
  failed: boolean;
  refresh: () => Promise<void>;
}

/** Study mates start focus sessions without telling the lobby, so it also looks for itself now and then. */
const POLL_MS = 60_000;
/** At most one read in this time, however many rooms change. */
const QUIET_MS = 2_000;
const LONGEST_QUIET_MS = 20_000;

/** Every change is read by everyone looking, so with more people studying they wait longer, and not all equally long. */
export function lobbyQuiet(studying: number, chance = Math.random()): number {
  const ms = Math.min(LONGEST_QUIET_MS, QUIET_MS + Math.max(0, studying - 20) * 120);
  return Math.round(ms * (ms > QUIET_MS ? 0.6 + 0.4 * chance : 1));
}

/** The room directory and study mates, kept up to date while the screen is open. */
export function useLobby(first?: { rooms: RoomListing[]; mates: StudyMate[]; demo: boolean }): Lobby {
  const [seen, setSeen] = useState<Omit<Lobby, "refresh">>({ rooms: first?.rooms ?? null, mates: first?.mates ?? null, demo: first?.demo ?? false, failed: false });
  const latest = useRef(0);
  const studying = useRef(0);
  const { rooms } = seen;
  useEffect(() => {
    studying.current = rooms?.reduce((n, r) => n + r.count, 0) ?? 0;
  }, [rooms]);

  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    const supabase = createClient();
    try {
      const [directory, mates, demo] = await Promise.all([readDirectory(supabase), readMates(supabase), readDemo(supabase)]);
      if (mine !== latest.current) return;
      serverClock.sync(directory.now);
      setSeen({ rooms: directory.rooms, mates, demo, failed: false });
    } catch {
      if (mine === latest.current) setSeen((s) => ({ ...s, failed: true }));
    }
  }, []);

  // Without a first page from the server, read at once.
  const empty = !first;
  useEffect(() => {
    let waiting: number | undefined;
    const soon = () => {
      waiting ??= window.setTimeout(() => {
        waiting = undefined;
        void refresh();
      }, lobbyQuiet(studying.current));
    };
    // Read once connected, so nothing falls between the first page and the first message.
    const channel = openChannel("rooms:lobby", {}, (ch) => ch.on("broadcast", { event: "changed" }, soon), (joined) => joined && soon());
    if (empty) void Promise.resolve().then(refresh);
    const look = () => document.visibilityState === "visible" && void refresh();
    const poll = window.setInterval(look, POLL_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearTimeout(waiting);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", look);
      channel.close();
    };
  }, [refresh, empty]);

  return { ...seen, refresh };
}
