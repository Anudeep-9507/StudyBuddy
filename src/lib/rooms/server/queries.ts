import "server-only";
import { getViewer } from "@/lib/auth/viewer";
import { createClient } from "@/lib/supabase/server";
import { alongside } from "@/lib/study-loop/server/read";
import { readBlocked, readDemo, readDirectory, readInvite, readMates, readMyRoom, readMyStatus, readPrivacy, readRequests } from "../reads";
import type { RoomPrivacySettings } from "../privacy";
import type { SeatChoice } from "../seats";
import { inviteCodeFrom, type FriendRequest, type OpenedInvite, type RoomListing, type StudyMate, type StudyRoom } from "../types";

/** The room to reconnect to on a full page load. Best effort: the app still works when this read fails. */
export async function loadSeat(): Promise<{ viewerId: string; room: StudyRoom | null; status: SeatChoice }> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  try {
    const [{ room }, status] = await Promise.all([readMyRoom(supabase), readMyStatus(supabase, viewer.id)]);
    return { viewerId: viewer.id, room, status };
  } catch (e) {
    console.warn((e as Error).message);
    return { viewerId: viewer.id, room: null, status: "auto" };
  }
}

export interface RoomsData {
  viewer: { id: string; name: string; avatarUrl?: string; username: string };
  rooms: RoomListing[];
  mates: StudyMate[];
  /** The simulated people are on (demo.ts). */
  demo: boolean;
  requests: FriendRequest[];
  /** For the desk's subject list. */
  subjects: string[];
}

export async function loadRooms(): Promise<RoomsData> {
  const supabase = await createClient();
  const signedIn = getViewer();
  const reads = Promise.all([
    readDirectory(supabase),
    readMates(supabase),
    signedIn.then((v) => readRequests(supabase, v.id)),
    supabase.from("subjects").select("name").is("archived_at", null).order("position").order("created_at"),
    readDemo(supabase),
  ]);
  const [viewer, [directory, mates, requests, subjects, demo]] = await alongside(signedIn, reads);
  return {
    viewer: { id: viewer.id, name: viewer.name, avatarUrl: viewer.avatarUrl, username: viewer.username },
    rooms: directory.rooms,
    mates,
    demo,
    requests,
    subjects: [...new Set((subjects.data ?? []).map((s) => s.name.slice(0, 60)))],
  };
}

/** The room an invite link leads to. The student can accept even when it can't be shown first. */
export async function loadInvite(text: string): Promise<OpenedInvite> {
  const code = inviteCodeFrom(text);
  try {
    return { code, room: await readInvite(await createClient(), code) };
  } catch (e) {
    console.warn((e as Error).message);
    return { code, room: undefined };
  }
}

/** What the student shows in rooms and who they blocked, or null when it can't be read. */
export async function loadPrivacy(): Promise<{ viewer: { id: string; name: string }; initial: RoomPrivacySettings; firstBlocked: { id: string; name: string }[] } | null> {
  const [viewer, supabase] = await Promise.all([getViewer(), createClient()]);
  try {
    const [initial, firstBlocked] = await Promise.all([readPrivacy(supabase, viewer.id), readBlocked(supabase)]);
    return { viewer: { id: viewer.id, name: viewer.name }, initial, firstBlocked };
  } catch (e) {
    console.warn((e as Error).message);
    return null;
  }
}
