"use client";

import type { RealtimeChannel, RealtimeChannelOptions } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

/**
 * A private Realtime channel. Supabase keeps one channel per topic, so leaving a room and coming straight back
 * would get the one still closing; a new channel waits for it.
 */
const closing = new Map<string, Promise<unknown>>();

export interface OpenChannel {
  /** Null until it has started to connect. */
  current: RealtimeChannel | null;
  close: () => void;
}

export function openChannel(
  topic: string,
  config: RealtimeChannelOptions["config"],
  listen: (channel: RealtimeChannel) => void,
  onStatus: (joined: boolean) => void,
): OpenChannel {
  const supabase = createClient();
  let closed = false;
  const open: OpenChannel = {
    current: null,
    close() {
      closed = true;
      if (!open.current) return;
      const done = supabase.removeChannel(open.current).catch(() => {});
      open.current = null;
      closing.set(topic, done);
      void done.then(() => closing.get(topic) === done && closing.delete(topic));
    },
  };
  void (async () => {
    await closing.get(topic);
    // The student's token has to be there before a private channel joins.
    await supabase.realtime.setAuth().catch(() => {});
    if (closed) return;
    const channel = supabase.channel(topic, { config: { ...config, private: true } });
    open.current = channel;
    listen(channel);
    // The client keeps trying to join again by itself after an error.
    channel.subscribe((status) => !closed && onStatus(status === "SUBSCRIBED"));
  })();
  return open;
}
