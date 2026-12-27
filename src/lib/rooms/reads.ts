import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { readPrivacyRow, type RoomPrivacySettings } from "./privacy";
import { readChoice, type SeatChoice } from "./seats";
import type { FriendInvite, FriendRequest, RoomInvite, RoomPerson, RoomListing, StudyMate, StudyRoom } from "./types";

type Client = SupabaseClient<Database>;

/** Reads for rooms and study mates, for the server (first load) and the browser (live updates) alike. */

function data<T>(res: { data: unknown; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Could not load study rooms: ${res.error.message}`);
  return res.data as T;
}

/** The room the student sits in, or null, with the database's clock. */
export async function readMyRoom(supabase: Client): Promise<{ room: StudyRoom | null; now: number | null }> {
  const row = data<(StudyRoom & { now: string }) | null>(await supabase.rpc("my_study_room"));
  if (!row) return { room: null, now: null };
  const { now, ...room } = row;
  const readAt = Date.parse(now);
  return { room: { ...room, readAt }, now: readAt };
}

/** What the student last said they are doing, saved with the seat they hold. */
export async function readMyStatus(supabase: Client, viewerId: string): Promise<SeatChoice> {
  const row = data<{ desk_status: string } | null>(
    await supabase.from("study_room_members").select("desk_status").eq("user_id", viewerId).is("left_at", null).order("last_seen_at", { ascending: false }).limit(1).maybeSingle(),
  );
  return readChoice(row?.desk_status);
}

/** The room an invite code opens, or null when it opens none. */
export async function readInvite(supabase: Client, code: string): Promise<RoomInvite | null> {
  return data<RoomInvite | null>(await supabase.rpc("study_room_invite", { p_invite_code: code }));
}

/** Rooms friends invite the student to now. None when they can't be read: the bell still has the rest. */
export async function readFriendInvites(supabase: Client): Promise<FriendInvite[]> {
  const { data: rows, error } = await supabase.rpc("my_room_invites");
  return error ? [] : (rows as unknown as FriendInvite[]);
}

export interface Directory {
  rooms: RoomListing[];
  now: number;
}

export async function readDirectory(supabase: Client): Promise<Directory> {
  const row = data<{ rooms: RoomListing[]; now: string }>(await supabase.rpc("list_study_rooms"));
  return { rooms: row.rooms, now: Date.parse(row.now) };
}

/** Whether an admin has the simulated people on (demo.ts). Not when it can't be read, as before the demo_people migration. */
export async function readDemo(supabase: Client): Promise<boolean> {
  const { data: row } = await supabase.from("demo_people").select("shown").maybeSingle();
  return row?.shown === true;
}

export async function readMates(supabase: Client): Promise<StudyMate[]> {
  return data<StudyMate[]>(await supabase.rpc("list_study_mates"));
}

type Person = { id: string; display_name: string; username: string; avatar_url: string | null };

/** Friend requests waiting for an answer, both ways. */
export async function readRequests(supabase: Client, viewerId: string): Promise<FriendRequest[]> {
  const rows = data<{ id: string; requester_id: string; requester: Person | null; addressee: Person | null }[]>(
    await supabase
      .from("friendships")
      .select(
        "id, requester_id, requester:profiles!friendships_requester_id_fkey(id, display_name, username, avatar_url), addressee:profiles!friendships_addressee_id_fkey(id, display_name, username, avatar_url)",
      )
      .eq("status", "pending")
      .order("created_at"),
  );
  // Someone they asked keeps their full name and username to themselves until they accept, so those come apart.
  const sent = await supabase.rpc("sent_friend_requests");
  const asked = new Map(((sent.data ?? []) as unknown as Omit<FriendRequest, "incoming">[]).map((r) => [r.id, r.person]));
  return rows.map((r) => {
    const incoming = r.requester_id !== viewerId;
    const other = incoming ? r.requester : r.addressee;
    return {
      id: r.id,
      incoming,
      person: asked.get(r.id) ?? { id: other?.id ?? r.id, name: other?.display_name ?? "Student", username: other?.username ?? "", avatarUrl: other?.avatar_url ?? null },
    };
  });
}

/** What the student shows others in rooms. */
export async function readPrivacy(supabase: Client, viewerId: string): Promise<RoomPrivacySettings> {
  return readPrivacyRow(data(await supabase.from("room_privacy").select("*").eq("user_id", viewerId).maybeSingle()));
}

export async function readBlocked(supabase: Client): Promise<{ id: string; name: string }[]> {
  const rows = data<{ blocked_id: string; label: string }[]>(await supabase.from("user_blocks").select("blocked_id, label").order("created_at", { ascending: false }));
  return rows.map((r) => ({ id: r.blocked_id, name: r.label }));
}

/** The people the host took out of a room. */
export async function readRemoved(supabase: Client, roomId: string): Promise<RoomPerson[]> {
  return data<RoomPerson[]>(await supabase.rpc("list_removed", { p_room_id: roomId }));
}
