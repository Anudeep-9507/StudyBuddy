"use client";

import { createClient } from "@/lib/supabase/client";
import type { RoomTimer } from "./timer";
import type { RoomSettings } from "./types";

/**
 * Changes to rooms and study mates. The database functions check every one of them; a failure is thrown as an
 * Error whose message can be shown to the student.
 */
const TRY_AGAIN = "That didn\u2019t work. Check your connection and try again.";

/** Our functions raise messages written for students; anything else gets the general one. */
function message(error: { code?: string; message?: string }): string {
  const ours = error.code && ["P0002", "23514", "42501"].includes(error.code);
  return ours && error.message && !/violates|permission denied/.test(error.message) ? error.message : TRY_AGAIN;
}

async function call<T>(request: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw new Error(message(error));
  return data as T;
}

const settingsArgs = (s: RoomSettings) => ({
  p_name: s.name.trim(),
  p_privacy: s.privacy,
  p_capacity: s.capacity,
  p_focus_minutes: s.focusMinutes,
  p_break_minutes: s.breakMinutes,
});

export type TimerAction = "start" | "pause" | "resume" | "skip" | "reset";
export type SeatState = "kept" | "lapsed" | "left" | "gone";

export const roomsApi = {
  create: (s: RoomSettings) => call<string>(createClient().rpc("create_study_room", settingsArgs(s))),
  update: (id: string, s: RoomSettings) => call<void>(createClient().rpc("update_study_room", { p_room_id: id, ...settingsArgs(s) })),
  close: (id: string) => call<void>(createClient().rpc("close_study_room", { p_room_id: id })),
  join: (to: { id: string } | { code: string }) =>
    call<string>(createClient().rpc("join_study_room", "id" in to ? { p_room_id: to.id } : { p_invite_code: to.code })),
  leave: () => call<void>(createClient().rpc("leave_study_room")),
  keepSeat: (id: string, announce = false) => call<SeatState>(createClient().rpc("keep_study_seat", { p_room_id: id, p_announce: announce })),
  timer: (id: string, action: TimerAction) => call<RoomTimer>(createClient().rpc("control_room_timer", { p_room_id: id, p_action: action })),
  desk: (id: string, subject: string, note: string) =>
    call<void>(createClient().rpc("update_desk_note", { p_room_id: id, p_subject: subject, p_note: note })),
};

export const matesApi = {
  /** Sets the username others find you by. */
  async setUsername(viewerId: string, username: string): Promise<void> {
    const { error } = await createClient().from("profiles").update({ username }).eq("id", viewerId);
    if (error) throw new Error(error.code === "23505" ? "That username is taken. Try another one." : TRY_AGAIN);
  },
  /** Asks the person with this exact username. Returns their name. */
  async ask(username: string): Promise<string> {
    const supabase = createClient();
    const found = await call<{ id: string; display_name: string }[]>(supabase.rpc("find_profile_by_username", { p_username: username }));
    const person = found[0];
    if (!person) throw new Error("Nobody has that username. Check it with your friend.");
    const { error } = await supabase.from("friendships").insert({ addressee_id: person.id });
    if (error?.code === "23505") throw new Error(`You and ${person.display_name} are already connected, or a request is waiting.`);
    if (error?.code === "23514") throw new Error("That\u2019s your own username.");
    if (error) throw new Error(TRY_AGAIN);
    return person.display_name;
  },
  accept: (id: string) => call<void>(createClient().from("friendships").update({ status: "accepted" }).eq("id", id)),
  /** Declines or takes back a request. */
  drop: (id: string) => call<void>(createClient().from("friendships").delete().eq("id", id).eq("status", "pending")),
  /** Ends a friendship. */
  remove: (viewerId: string, mateId: string) =>
    call<void>(
      createClient()
        .from("friendships")
        .delete()
        .or(`and(requester_id.eq.${viewerId},addressee_id.eq.${mateId}),and(requester_id.eq.${mateId},addressee_id.eq.${viewerId})`),
    ),
};

/** A username as the database accepts it, or what is wrong with it. */
export function usernameProblem(username: string): string | null {
  return /^[a-z0-9_]{3,24}$/.test(username) ? null : "Use 3 to 24 letters, numbers or underscores.";
}
