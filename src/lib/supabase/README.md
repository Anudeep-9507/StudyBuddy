# Supabase clients

- `server.ts`: `createClient()` for Server Components, Server Actions and Route Handlers. Acts as the signed-in user
  through the session cookie, so RLS applies. It reads cookies, so callers sit behind a `<Suspense>` boundary.
- `client.ts`: `createClient()` for Client Components (Realtime presence, live updates).
- `proxy.ts`: `updateSession()`, called from `src/proxy.ts` on every request. Refreshes the session and redirects
  signed-out visitors to `/login?next=…`.
- `database.types.ts`: types for the schema in `supabase/migrations`. Regenerate after a migration with
  `npx supabase gen types typescript --local > src/lib/supabase/database.types.ts`.

The signed-in student is read once per request with `getViewer()` from `src/lib/auth/viewer.ts` (server) or
`useViewer()` from `src/components/shell/ViewerProvider.tsx` (client, behind Suspense).

## Supabase project settings

In the Supabase dashboard under Authentication > URL Configuration, set the Site URL to the app's URL and add
`<app URL>/**` to the redirect URLs (for local development, `http://localhost:3100/**`). An address missing from the
list sends people to the Site URL instead. Email links for sign-up confirmation and password reset all land on
`/auth/confirm`, which accepts both the PKCE `code` and the `token_hash` link formats. Google logins land on
`/auth/callback`.

Google login is switched off in the app for now; see "Google login" in `handoff.md`. It is set up in Supabase under
Authentication > Sign In / Providers. Its client secret lives only there; the Google Cloud OAuth
client needs `https://<project ref>.supabase.co/auth/v1/callback` as an authorized redirect URI.
