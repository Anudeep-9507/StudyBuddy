"use client";

import { createClient } from "@/lib/supabase/client";
import type { SeatChoice } from "./seats";
import type { RoomTimer } from "./timer";
import { cleanDisplayName, displayNameProblem, type RoomPrivacySettings } from "./privacy";
import type { Cheer, FriendProfile, RoomRules, RoomSettings } from "./types";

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
export type SeatState = "kept" | "lapsed" | "left" | "gone" | "removed";

export const roomsApi = {
  create: (s: RoomSettings) => call<string>(createClient().rpc("create_study_room", settingsArgs(s))),
  update: (id: string, s: RoomSettings) => call<void>(createClient().rpc("update_study_room", { p_room_id: id, ...settingsArgs(s) })),
  close: (id: string) => call<void>(createClient().rpc("close_study_room", { p_room_id: id })),
  join: (to: { id: string } | { code: string }) =>
    call<string>(createClient().rpc("join_study_room", "id" in to ? { p_room_id: to.id } : { p_invite_code: to.code })),
  /** A seat in the common room, unless they sit somewhere already. */
  joinAny: () => call<string>(createClient().rpc("join_any_study_room")),
  leave: () => call<void>(createClient().rpc("leave_study_room")),
  /** `status` also saves what the student is doing: only "auto" counts as study for the streak. */
  keepSeat: (id: string, { announce = false, status }: { announce?: boolean; status?: SeatChoice } = {}) =>
    call<SeatState>(createClient().rpc("keep_study_seat", { p_room_id: id, p_announce: announce, p_status: status })),
  timer: (id: string, action: TimerAction) => call<RoomTimer>(createClient().rpc("control_room_timer", { p_room_id: id, p_action: action })),
  /** Whether the focus timer seats them by itself. */
  setAuto: (viewerId: string, on: boolean) => call<void>(createClient().from("profiles").update({ auto_room: on }).eq("id", viewerId)),
  desk: (id: string, subject: string, note: string) =>
    call<void>(createClient().rpc("update_desk_note", { p_room_id: id, p_subject: subject, p_note: note })),
  /** A cheer for one person, or for everyone without a target. A nudge is for one person who isn't focusing. */
  signal: (kind: Cheer | "nudge", target?: string) => call<void>(createClient().rpc("room_signal", { p_kind: kind, p_target: target })),
  askPair: (person: string) => call<void>(createClient().rpc("ask_pair", { p_target: person })),
  answerPair: (id: string, accept: boolean) => call<void>(createClient().rpc("answer_pair", { p_id: id, p_accept: accept })),
  endPair: () => call<void>(createClient().rpc("end_pair")),
  /** Puts an invite to the room they are in into a friend's bell. */
  inviteFriend: (person: string) => call<void>(createClient().rpc("invite_friend", { p_friend: person })),
  /** Takes friends' invites to this room out of the bell. */
  answerInvite: (code: string) => call<void>(createClient().rpc("answer_room_invite", { p_invite_code: code })),
  startSprint: (minutes: number) => call<string>(createClient().rpc("start_sprint", { p_minutes: minutes })),
  joinSprint: (id: string) => call<string>(createClient().rpc("join_sprint", { p_id: id })),
  finishSprint: (id: string) => call<void>(createClient().rpc("finish_sprint", { p_id: id })),
};

/** What the host of a room can do. */
export const hostApi = {
  rules: (id: string, r: RoomRules) =>
    call<void>(createClient().rpc("set_room_rules", { p_room_id: id, p_locked: r.locked, p_reactions: r.reactions, p_timer_by: r.timerBy, p_invites_by: r.invitesBy })),
  renewCode: (id: string) => call<string>(createClient().rpc("renew_room_code", { p_room_id: id })),
  remove: (id: string, person: string) => call<void>(createClient().rpc("remove_from_room", { p_room_id: id, p_user: person })),
  letBack: (id: string, person: string) => call<void>(createClient().rpc("let_back_in", { p_room_id: id, p_user: person })),
  handOver: (id: string, person: string) => call<void>(createClient().rpc("hand_over_room", { p_room_id: id, p_user: person })),
};

export const privacyApi = {
  save: (viewerId: string, s: RoomPrivacySettings) =>
    call<void>(
      createClient().from("room_privacy").upsert({
        user_id: viewerId,
        see_name: s.name,
        see_subject: s.subject,
        see_time: s.time,
        see_streak: s.streak,
        who_cheer: s.cheer,
        who_ask: s.ask,
        show_mates: s.showMates,
      }),
    ),
  /** Changes what others call them in rooms. Takes what was typed; empty goes back to the first name, as null. */
  async setDisplayName(viewerId: string, text: string): Promise<string | null> {
    const name = cleanDisplayName(text);
    const problem = displayNameProblem(name);
    if (problem) throw new Error(problem);
    await call<void>(createClient().from("room_privacy").upsert({ user_id: viewerId, room_name: name || null }));
    return name || null;
  },
  block: (person: string) => call<void>(createClient().rpc("block_user", { p_user: person })),
  unblock: (person: string) => call<void>(createClient().rpc("unblock_user", { p_user: person })),
};

export const matesApi = {
  /** Changes the username others find you by. Takes what was typed, and returns the username as saved. */
  async setUsername(viewerId: string, text: string): Promise<string> {
    const username = cleanUsername(text);
    const problem = usernameProblem(username);
    if (problem) throw new Error(problem);
    const { error } = await createClient().from("profiles").update({ username }).eq("id", viewerId);
    if (error) throw new Error(error.code === "23505" ? "That username is taken. Try another one." : TRY_AGAIN);
    return username;
  },
  /** The person with this exact username. */
  async find(viewerId: string, username: string): Promise<FriendProfile> {
    const found = await call<{ id: string; username: string; display_name: string; avatar_url: string | null }[]>(
      createClient().rpc("find_profile_by_username", { p_username: cleanUsername(username) }),
    );
    const person = found[0];
    if (!person) throw new Error("Nobody has that username. Check it with your friend.");
    if (person.id === viewerId) throw new Error("That\u2019s your own username.");
    return { id: person.id, name: person.display_name, username: person.username, avatarUrl: person.avatar_url };
  },
  async ask(person: Pick<FriendProfile, "id" | "name">): Promise<void> {
    const { error } = await createClient().from("friendships").insert({ addressee_id: person.id });
    if (error?.code === "23505") throw new Error(`You and ${person.name} are already connected, or a request is waiting.`);
    if (error) throw new Error(message(error));
  },
  accept: (id: string) => call<void>(createClient().from("friendships").update({ status: "accepted" }).eq("id", id)),
  /** Accepts the request this person sent. */
  acceptFrom: (viewerId: string, person: string) =>
    call<void>(createClient().from("friendships").update({ status: "accepted" }).eq("requester_id", person).eq("addressee_id", viewerId)),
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

/** A username as it is saved, from what someone typed or pasted. */
export const cleanUsername = (text: string): string => text.trim().replace(/^@/, "").toLowerCase();

/** A username as the database accepts it, or what is wrong with it. */
export function usernameProblem(username: string): string | null {
  return /^[a-z0-9_]{3,24}$/.test(username) ? null : "Use 3 to 24 letters, numbers or underscores.";
}
