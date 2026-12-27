import { createClient } from "@/lib/supabase/server";
import { Announcement } from "./Announcement";

/** The announcement that is up, if any. A failed read shows nothing: it must never stand in the way of studying. */
export async function LiveAnnouncement() {
  const supabase = await createClient();
  const { data } = await supabase.from("announcements").select("id, message").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data && <Announcement id={data.id} message={data.message} />;
}
