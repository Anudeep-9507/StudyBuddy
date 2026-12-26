import "server-only";
import { createClient } from "@/lib/supabase/server";

/** How many topics the student has studied. Best effort: 0 when it can't be read, and nothing is said about it. */
export async function countMastered(): Promise<number> {
  const { count, error } = await (await createClient()).from("topics").select("id", { count: "exact", head: true }).in("status", ["studied", "revised"]);
  if (error) console.warn("topics count failed:", error.message);
  return count ?? 0;
}
