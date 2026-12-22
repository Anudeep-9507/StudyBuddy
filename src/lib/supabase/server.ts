import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabaseEnv } from "./env";

/**
 * The Supabase client for Server Components, Server Actions and Route Handlers. It acts as the signed-in user
 * (from the session cookie), so Row Level Security applies to every query. Create one per request.
 */
export async function createClient() {
  // Read the request first, and mark what follows as request-time work: supabase-js reads the clock to check
  // token expiry, which cacheComponents would otherwise flag while prerendering.
  const cookieStore = await cookies();
  await io();
  const { url, key } = supabaseEnv();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components can't set cookies. proxy.ts refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
