import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { readDirectory, readMates, readMyRoom, readRequests } from "../reads";
import type { FriendRequest, RoomListing, StudyMate, StudyRoom } from "../types";

/** The room to reconnect to on a full page load. Best effort: the app still works when this read fails. */
export async function loadSeat(): Promise<{ viewerId: string; room: StudyRoom | null }> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  try {
    return { viewerId: viewer.id, room: (await readMyRoom(supabase)).room };
  } catch (e) {
    console.warn((e as Error).message);
    return { viewerId: viewer.id, room: null };
  }
}

export interface RoomsData {
  viewer: { id: string; username: string | null };
  rooms: RoomListing[];
  mates: StudyMate[];
  requests: FriendRequest[];
  /** For the desk's subject list. */
  subjects: string[];
}

export async function loadRooms(): Promise<RoomsData> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  const [directory, mates, requests, subjects, profile] = await Promise.all([
    readDirectory(supabase),
    readMates(supabase),
    readRequests(supabase, viewer.id),
    supabase.from("subjects").select("name").is("archived_at", null).order("position").order("created_at"),
    supabase.from("profiles").select("username").eq("id", viewer.id).maybeSingle(),
  ]);
  return {
    viewer: { id: viewer.id, username: profile.data?.username ?? null },
    rooms: directory.rooms,
    mates,
    requests,
    subjects: [...new Set((subjects.data ?? []).map((s) => s.name.slice(0, 60)))],
  };
}
