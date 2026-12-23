import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Where a subject with this name goes: last in the list, or `taken` when there already is one called that, whatever
 * its capitals. `except` is the subject being renamed. Null when the subjects couldn't be read.
 */
export async function placeSubject(
  supabase: Client,
  name: string,
  except?: string,
): Promise<{ taken: { id: string; name: string } | null; position: number } | null> {
  const { data, error } = await supabase.from("subjects").select("id, name, position").is("archived_at", null);
  if (error) return null;
  const wanted = name.trim().toLowerCase();
  return {
    taken: data.find((s) => s.id !== except && s.name.trim().toLowerCase() === wanted) ?? null,
    position: Math.max(-1, ...data.map((s) => s.position)) + 1,
  };
}
