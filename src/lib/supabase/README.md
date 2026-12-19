# Supabase client (reserved)

This folder is where the Supabase clients go. It is owned by the **data model and sign-in** workstream; the app shell
deliberately installs nothing here so that workstream can choose the setup.

Expected shape, following the current `@supabase/ssr` guidance for the Next.js App Router:

- `client.ts`: the browser client, for Client Components (Realtime presence, live rooms).
- `server.ts`: the server client, for Server Components, Server Actions and Route Handlers, reading the session from cookies.
- `src/proxy.ts` (Next.js 16's replacement for middleware) to refresh the auth session on each request.
- Generated database types in `src/lib/supabase/database.types.ts`.

Environment variables are listed in `.env.example` at the repo root. Keep the service-role key server-only.

Where the shell expects real data:

- `src/app/(app)/layout.tsx` passes a placeholder `viewer` (`{ name: "Guest" }`) to `AppShell`. Replace it with the
  signed-in profile, and redirect signed-out visitors to sign-in there or in `proxy.ts`.
- `src/app/(app)/today/sample-data.ts` holds the design system's sample day. The study-loop workstream replaces it.
- Theme and Buddy preferences live in `src/lib/preferences/store.ts` (localStorage). They can move to the profile later
  without changing the hooks.
