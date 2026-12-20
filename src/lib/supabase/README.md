# Supabase clients

- `server.ts`: `createClient()` for Server Components, Server Actions and Route Handlers. Acts as the signed-in user
  through the session cookie, so RLS applies. It reads cookies, so callers sit behind a `<Suspense>` boundary.
- `client.ts`: `createClient()` for Client Components (Realtime presence, live updates).
- `proxy.ts`: `updateSession()`, called from `src/proxy.ts` on every request. Refreshes the session and redirects
  signed-out visitors to `/sign-in?next=…`.
- `database.types.ts`: types for the schema in `supabase/migrations`. Regenerate after a migration with
  `npx supabase gen types typescript --local > src/lib/supabase/database.types.ts`.

The signed-in student is read once per request with `getViewer()` from `src/lib/auth/viewer.ts` (server) or
`useViewer()` from `src/components/shell/ViewerProvider.tsx` (client, behind Suspense).

## Supabase project settings

In the Supabase dashboard under Authentication > URL Configuration, set the Site URL to the app's URL and add
`<app URL>/auth/confirm` to the redirect URLs (for local development, `http://localhost:3100/auth/confirm`). Email
links for sign-up confirmation, sign-in links and password reset all land on `/auth/confirm`, which accepts both the
PKCE `code` and the `token_hash` link formats.
