import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { FriendRequest, RoomListing, StudyMate, StudyRoom } from "./types";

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
  return { room, now: Date.parse(now) };
}

export interface Directory {
  rooms: RoomListing[];
  now: number;
}

export async function readDirectory(supabase: Client): Promise<Directory> {
  const row = data<{ rooms: RoomListing[]; now: string }>(await supabase.rpc("list_study_rooms"));
  return { rooms: row.rooms, now: Date.parse(row.now) };
}

export async function readMates(supabase: Client): Promise<StudyMate[]> {
  return data<StudyMate[]>(await supabase.rpc("list_study_mates"));
}

type Person = { id: string; display_name: string; username: string | null; avatar_url: string | null };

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
  return rows.map((r) => {
    const incoming = r.requester_id !== viewerId;
    const other = incoming ? r.requester : r.addressee;
    return {
      id: r.id,
      incoming,
      person: { id: other?.id ?? r.id, name: other?.display_name ?? "Student", username: other?.username ?? null, avatarUrl: other?.avatar_url ?? null },
    };
  });
}
