import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Functions = Database["public"]["Functions"];
type AdminRead = "admin_overview" | "admin_students" | "admin_student" | "admin_rooms" | "admin_feedback" | "admin_announcements";

/**
 * Whether the person logged in is an admin. The database decides (private.admins), and checks again in every admin_*
 * function, so this only chooses what to show. False while the migration isn't there.
 */
export const isAdmin = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_admin");
  return data === true;
});

/** The answer of an admin_* function. Anyone else gets the same page as for an address that doesn't exist. */
export async function adminRead<T>(fn: AdminRead, args?: Functions[AdminRead]["Args"]): Promise<T> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args as never);
  if (error?.code === "42501") notFound();
  if (error) throw new Error(`Could not load the admin page: ${error.message}`);
  return data as T;
}
