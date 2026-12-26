import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Streak } from "../streak";

/** The streak, brought up to date by the database (see the streak_freezes migration). Null when it can't be read. */
export const loadStreak = cache(async (): Promise<Streak | null> => {
  const { data, error } = await (await createClient()).rpc("my_streak");
  if (error) console.warn("my_streak failed:", error.message);
  return (data as unknown as Streak | null) ?? null;
});
