import { createClient } from "@/lib/supabase/server";

/** The page tells this while it closes (see lib/rooms/store.ts), when it can no longer wait for Supabase itself. */
export async function POST() {
  const supabase = await createClient();
  const { error } = await supabase.rpc("exit_study_room");
  // Their seat then runs out by itself some minutes later.
  if (error) console.warn("exit_study_room failed:", error.message);
  return new Response(null, { status: 204 });
}
